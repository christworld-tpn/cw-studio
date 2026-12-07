#include "CWListen.hpp"

#include <obs.hpp>
#include <obs-frontend-api.h>
#include <util/platform.h>
#include <util/util.hpp>
#include <obs-websocket-api.h>
#include <whisper.h>
#include <utility/platform.hpp>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

namespace {

const int SR = 16000;

// Bible book names help the speech engine spell them correctly
const char *PROMPT = "Turn your Bibles to Genesis, Exodus, Leviticus, Numbers, Deuteronomy, Joshua, Judges, Ruth, "
		     "Samuel, Kings, Chronicles, Ezra, Nehemiah, Esther, Job, Psalms, Proverbs, Ecclesiastes, Song of "
		     "Solomon, Isaiah, Jeremiah, Lamentations, Ezekiel, Daniel, Hosea, Joel, Amos, Obadiah, Jonah, Micah, "
		     "Nahum, Habakkuk, Zephaniah, Haggai, Zechariah, Malachi, Matthew, Mark, Luke, John, Acts, Romans, "
		     "Corinthians, Galatians, Ephesians, Philippians, Colossians, Thessalonians, Timothy, Titus, Philemon, "
		     "Hebrews, James, Peter, Jude, Revelation. Chapter 3 verse 16.";

struct Listener {
	obs_websocket_vendor vendor = nullptr;
	std::mutex m;               // guards pending, source
	std::vector<float> pending; // 16 kHz mono, waiting for the worker
	OBSWeakSource source;
	std::string sourceName;
	std::thread worker;
	std::atomic<bool> running{false};
	whisper_context *ctx = nullptr;
	// resampler state
	double step = 3.0, acc = 0.0, sum = 0.0;
	int count = 0;
	std::string state = "stopped";
};
Listener L;

void Emit(const char *type, obs_data_t *d)
{
	if (L.vendor)
		obs_websocket_vendor_emit_event(L.vendor, type, d);
}

void EmitState(const char *state, const char *message = "")
{
	L.state = state;
	OBSDataAutoRelease d = obs_data_create();
	obs_data_set_string(d, "state", state);
	obs_data_set_string(d, "message", message);
	obs_data_set_string(d, "source", L.sourceName.c_str());
	Emit("listen_state", d);
}

void AudioCallback(void *, obs_source_t *, const struct audio_data *audio, bool)
{
	if (!L.running || !audio || !audio->data[0])
		return;
	const float *a = (const float *)audio->data[0];
	const float *b = audio->data[1] ? (const float *)audio->data[1] : nullptr;
	std::vector<float> out;
	out.reserve(audio->frames / 2 + 2);
	for (uint32_t i = 0; i < audio->frames; i++) {
		L.sum += b ? (a[i] + b[i]) * 0.5 : a[i];
		L.count++;
		L.acc += 1.0;
		if (L.acc >= L.step) {
			out.push_back((float)(L.sum / L.count));
			L.sum = 0.0;
			L.count = 0;
			L.acc -= L.step;
		}
	}
	std::lock_guard<std::mutex> lock(L.m);
	L.pending.insert(L.pending.end(), out.begin(), out.end());
	if (L.pending.size() > (size_t)SR * 30) // never let it grow without end
		L.pending.erase(L.pending.begin(), L.pending.end() - SR * 30);
}

std::string Clean(std::string t)
{
	// drop things like [BLANK_AUDIO] and (music)
	std::string out;
	int depth = 0;
	for (char c : t) {
		if (c == '[' || c == '(')
			depth++;
		else if ((c == ']' || c == ')') && depth > 0)
			depth--;
		else if (!depth)
			out += c;
	}
	size_t s = out.find_first_not_of(" \t\n"), e = out.find_last_not_of(" \t\n");
	return s == std::string::npos ? std::string() : out.substr(s, e - s + 1);
}

std::string Transcribe(std::vector<float> chunk, double &ms)
{
	if (!L.ctx)
		return std::string();
	if (chunk.size() < (size_t)SR + SR / 10)
		chunk.resize((size_t)SR + SR / 10, 0.0f);
	whisper_full_params p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
	unsigned hw = std::thread::hardware_concurrency();
	p.n_threads = (int)std::clamp(hw > 1 ? hw - 1 : 1u, 1u, 8u);
	p.language = "en";
	p.translate = false;
	p.no_context = true;
	p.no_timestamps = true;
	p.print_progress = false;
	p.print_realtime = false;
	p.print_timestamps = false;
	p.print_special = false;
	p.suppress_blank = true;
	p.temperature_inc = 0.0f;
	p.initial_prompt = PROMPT;
	auto t0 = std::chrono::steady_clock::now();
	std::string text;
	if (whisper_full(L.ctx, p, chunk.data(), (int)chunk.size()) == 0) {
		int n = whisper_full_n_segments(L.ctx);
		for (int i = 0; i < n; i++)
			text += whisper_full_get_segment_text(L.ctx, i);
	}
	ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
	return Clean(text);
}

void SendText(const std::string &t, bool final)
{
	if (t.empty())
		return;
	OBSDataAutoRelease d = obs_data_create();
	obs_data_set_string(d, "text", t.c_str());
	obs_data_set_bool(d, "final", final);
	Emit("transcript", d);
}

void Work()
{
	if (!L.ctx) {
		EmitState("loading", "Opening the speech engine…");
		std::string path;
		if (!GetDataFilePath("cw-whisper/ggml-base.en-q5_1.bin", path)) {
			EmitState("error", "The speech engine file is missing. Please reinstall CW Studio.");
			L.running = false;
			return;
		}
		whisper_context_params cp = whisper_context_default_params();
		cp.use_gpu = false;
		L.ctx = whisper_init_from_file_with_params(path.c_str(), cp);
		if (!L.ctx) {
			EmitState("error", "The speech engine could not start.");
			L.running = false;
			return;
		}
	}
	EmitState("listening", "");

	const size_t FRAME = SR / 10; // 100 ms
	std::vector<float> buf, chunk;
	float floor = 0.01f;
	size_t speech = 0, silence = 0, sinceLevel = 0;
	double lastMs = 9999.0;
	auto lastPartial = std::chrono::steady_clock::now();

	while (L.running) {
		std::this_thread::sleep_for(std::chrono::milliseconds(80));
		{
			std::lock_guard<std::mutex> lock(L.m);
			buf.insert(buf.end(), L.pending.begin(), L.pending.end());
			L.pending.clear();
		}
		bool cut = false;
		size_t used = 0;
		while (buf.size() - used >= FRAME) {
			const float *f = buf.data() + used;
			double e = 0.0;
			for (size_t i = 0; i < FRAME; i++)
				e += (double)f[i] * f[i];
			float rms = (float)std::sqrt(e / FRAME);
			floor = rms < floor ? rms : floor + (rms - floor) * 0.002f;
			bool talk = rms > std::max(0.006f, floor * 2.5f);
			if (talk || !chunk.empty())
				chunk.insert(chunk.end(), f, f + FRAME);
			if (talk) {
				speech += FRAME;
				silence = 0;
			} else {
				silence += FRAME;
			}
			if (speech == 0 && chunk.size() > (size_t)SR) // only quiet so far: let it go
				chunk.clear();
			used += FRAME;
			if (++sinceLevel >= 2) {
				sinceLevel = 0;
				OBSDataAutoRelease d = obs_data_create();
				obs_data_set_double(d, "level", std::min(1.0, (double)rms * 6.0));
				Emit("level", d);
			}
			// a pause after speaking, or 8 seconds of talk: write it down
			if ((speech >= (size_t)SR / 2 && silence >= (size_t)SR * 6 / 10) || chunk.size() >= (size_t)SR * 8) {
				cut = true;
				break;
			}
		}
		buf.erase(buf.begin(), buf.begin() + (long long)used);

		if (cut) {
			std::string t = Transcribe(chunk, lastMs);
			SendText(t, true);
			chunk.clear();
			speech = silence = 0;
			lastPartial = std::chrono::steady_clock::now();
		} else if (chunk.size() >= (size_t)SR * 2 && lastMs < 1800.0 &&
			   std::chrono::steady_clock::now() - lastPartial > std::chrono::milliseconds(2200)) {
			// on a fast computer, show words while the preacher is still speaking
			std::string t = Transcribe(chunk, lastMs);
			SendText(t, false);
			lastPartial = std::chrono::steady_clock::now();
		}
	}
}

void Stop()
{
	if (!L.running && !L.worker.joinable())
		return;
	L.running = false;
	{
		OBSSourceAutoRelease src = obs_weak_source_get_source(L.source);
		if (src)
			obs_source_remove_audio_capture_callback(src, AudioCallback, nullptr);
	}
	if (L.worker.joinable())
		L.worker.join();
	L.source = nullptr;
	EmitState("stopped", "");
}

bool Start(const std::string &name, std::string &err)
{
	Stop();
	OBSSourceAutoRelease src = obs_get_source_by_name(name.c_str());
	if (!src) {
		err = "That microphone was not found.";
		return false;
	}
	audio_t *audio = obs_get_audio();
	uint32_t rate = audio ? audio_output_get_sample_rate(audio) : 48000;
	L.step = (double)rate / SR;
	L.acc = L.sum = 0.0;
	L.count = 0;
	{
		std::lock_guard<std::mutex> lock(L.m);
		L.pending.clear();
		L.sourceName = name;
		L.source = OBSGetWeakRef(src);
	}
	L.running = true;
	obs_source_add_audio_capture_callback(src, AudioCallback, nullptr);
	L.worker = std::thread(Work);
	return true;
}

/* ---------------- requests from the CW Scripture panel ---------------- */

void ReqSources(obs_data_t *, obs_data_t *res, void *)
{
	OBSDataArrayAutoRelease arr = obs_data_array_create();
	obs_enum_sources(
		[](void *param, obs_source_t *s) {
			if (!(obs_source_get_output_flags(s) & OBS_SOURCE_AUDIO))
				return true;
			OBSDataAutoRelease d = obs_data_create();
			obs_data_set_string(d, "name", obs_source_get_name(s));
			obs_data_set_string(d, "kind", obs_source_get_id(s));
			obs_data_array_push_back((obs_data_array_t *)param, d);
			return true;
		},
		arr.Get());
	obs_data_set_array(res, "sources", arr);
	obs_data_set_string(res, "state", L.state.c_str());
	obs_data_set_string(res, "source", L.sourceName.c_str());
}

void ReqStart(obs_data_t *req, obs_data_t *res, void *)
{
	std::string err;
	bool ok = Start(obs_data_get_string(req, "source"), err);
	obs_data_set_bool(res, "ok", ok);
	obs_data_set_string(res, "message", err.c_str());
}

void ReqStop(obs_data_t *, obs_data_t *res, void *)
{
	Stop();
	obs_data_set_bool(res, "ok", true);
}

void FrontendEvent(enum obs_frontend_event e, void *)
{
	if (e == OBS_FRONTEND_EVENT_EXIT)
		CWListenShutdown();
}

void QuietLog(enum ggml_log_level, const char *, void *) {}

} // namespace

void CWListenInit()
{
	whisper_log_set(QuietLog, nullptr);
	L.vendor = obs_websocket_register_vendor("cwstudio");
	if (!L.vendor) {
		blog(LOG_WARNING, "[CW Studio] Offline listening: the built-in link is not available");
		return;
	}
	obs_websocket_vendor_register_request(L.vendor, "listen_sources", ReqSources, nullptr);
	obs_websocket_vendor_register_request(L.vendor, "listen_start", ReqStart, nullptr);
	obs_websocket_vendor_register_request(L.vendor, "listen_stop", ReqStop, nullptr);
	obs_frontend_add_event_callback(FrontendEvent, nullptr);
	blog(LOG_INFO, "[CW Studio] Offline listening ready");
}

void CWListenShutdown()
{
	Stop();
	if (L.ctx) {
		whisper_free(L.ctx);
		L.ctx = nullptr;
	}
}
