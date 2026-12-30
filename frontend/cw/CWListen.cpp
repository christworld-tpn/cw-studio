#include "CWListen.hpp"
#include "CWPhone.hpp"

#include <obs.hpp>
#include <obs-frontend-api.h>
#include <util/platform.h>
#include <util/util.hpp>
#include <util/config-file.h>
#include <obs-websocket-api.h>
#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#endif
#include <utility/platform.hpp>

#include <QCoreApplication>
#include <QMetaObject>
#include <curl/curl.h>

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

/* The instant speech engine (Vosk, Apache 2.0). It is loaded from CW Studio's own folder when listening starts,
   so nothing is used until then. It writes words while they are being spoken and runs well on small laptops. */
struct VoskModel;
struct VoskRecognizer;
struct VoskApi {
	VoskModel *(*model_new)(const char *) = nullptr;
	void (*model_free)(VoskModel *) = nullptr;
	VoskRecognizer *(*rec_new)(VoskModel *, float) = nullptr;
	VoskRecognizer *(*rec_new_grm)(VoskModel *, float, const char *) = nullptr;
	void (*rec_free)(VoskRecognizer *) = nullptr;
	int (*accept_s)(VoskRecognizer *, const short *, int) = nullptr;
	const char *(*result)(VoskRecognizer *) = nullptr;
	const char *(*partial)(VoskRecognizer *) = nullptr;
	void (*set_log_level)(int) = nullptr;
	bool ok = false;
};
VoskApi V;

bool LoadEngine(std::string &err)
{
	if (V.ok)
		return true;
#ifdef _WIN32
	std::string dll;
	if (!GetDataFilePath("cw-vosk/libvosk.dll", dll)) {
		err = "The listening engine is missing. Please reinstall CW Studio.";
		return false;
	}
	/* Windows needs back-slashes and the engine's own folder in the search path, otherwise the helper files
	   next to libvosk.dll (libgcc, libstdc++, winpthread) are not found and loading fails. */
	std::wstring wdll;
	{
		int n = MultiByteToWideChar(CP_UTF8, 0, dll.c_str(), -1, nullptr, 0);
		wdll.resize(n > 0 ? n - 1 : 0);
		if (n > 0)
			MultiByteToWideChar(CP_UTF8, 0, dll.c_str(), -1, wdll.data(), n);
		std::replace(wdll.begin(), wdll.end(), L'/', L'\\');
		/* CW Studio's data folder is given relative to the program folder ("../../data/...");
		   Windows needs the full path to load the engine and its helper files */
		wchar_t full[MAX_PATH * 4];
		DWORD fn = GetFullPathNameW(wdll.c_str(), MAX_PATH * 4, full, nullptr);
		if (fn > 0 && fn < MAX_PATH * 4)
			wdll = full;
	}
	std::wstring wdir = wdll.substr(0, wdll.find_last_of(L'\\'));
	HMODULE h = LoadLibraryExW(wdll.c_str(), nullptr,
				   LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_DEFAULT_DIRS);
	DWORD e1 = h ? 0 : GetLastError();
	if (!h) {
		/* older way, for unusual Windows setups */
		SetDllDirectoryW(wdir.c_str());
		h = LoadLibraryExW(wdll.c_str(), nullptr, LOAD_WITH_ALTERED_SEARCH_PATH);
		SetDllDirectoryW(nullptr);
	}
	if (!h) {
		DWORD e2 = GetLastError();
		blog(LOG_WARNING, "[CW Studio] Listening engine failed to load from '%s' (errors %lu, %lu)", dll.c_str(),
		     (unsigned long)e1, (unsigned long)e2);
		if (e2 == ERROR_MOD_NOT_FOUND || e1 == ERROR_MOD_NOT_FOUND)
			err = "Some listening engine files are missing. Please reinstall CW Studio.";
		else if (e2 == ERROR_BAD_EXE_FORMAT || e1 == ERROR_BAD_EXE_FORMAT)
			err = "The listening engine files are damaged. Please reinstall CW Studio.";
		else
			err = "The listening engine could not start on this computer (code " + std::to_string(e2) + ").";
		return false;
	}
	blog(LOG_INFO, "[CW Studio] Listening engine loaded from '%ls'", wdll.c_str());
	auto get = [&](const char *name) { return (void *)GetProcAddress(h, name); };
	V.model_new = (VoskModel * (*)(const char *)) get("vosk_model_new");
	V.model_free = (void (*)(VoskModel *))get("vosk_model_free");
	V.rec_new = (VoskRecognizer * (*)(VoskModel *, float)) get("vosk_recognizer_new");
	V.rec_free = (void (*)(VoskRecognizer *))get("vosk_recognizer_free");
	V.rec_new_grm = (VoskRecognizer * (*)(VoskModel *, float, const char *)) get("vosk_recognizer_new_grm");
	V.accept_s = (int (*)(VoskRecognizer *, const short *, int))get("vosk_recognizer_accept_waveform_s");
	V.result = (const char *(*)(VoskRecognizer *))get("vosk_recognizer_result");
	V.partial = (const char *(*)(VoskRecognizer *))get("vosk_recognizer_partial_result");
	V.set_log_level = (void (*)(int))get("vosk_set_log_level");
	V.ok = V.model_new && V.model_free && V.rec_new && V.rec_free && V.accept_s && V.result && V.partial;
	if (!V.ok)
		err = "The listening engine is damaged. Please reinstall CW Studio.";
	else if (V.set_log_level)
		V.set_log_level(-1);
	return V.ok;
#else
	err = "Offline listening is available on Windows.";
	return false;
#endif
}

std::string JsonText(const char *json, const char *key)
{
	if (!json)
		return std::string();
	OBSDataAutoRelease d = obs_data_create_from_json(json);
	return d ? std::string(obs_data_get_string(d, key)) : std::string();
}

struct Listener {
	obs_websocket_vendor vendor = nullptr;
	std::mutex m;               // guards everything below except the atomics
	std::vector<float> pending; // 16 kHz mono, waiting for the worker
	bool want = false;          // what the panel asked for
	std::string wantSource;
	uint64_t wantGen = 0;
	std::string state = "stopped", sourceName;
	std::thread worker;
	std::atomic<bool> quit{false};
	std::atomic<bool> capturing{false};
	VoskModel *model = nullptr;     // only touched by the worker
	VoskRecognizer *rec = nullptr;
	// resampler state (audio thread only)
	double step = 3.0, acc = 0.0, sum = 0.0;
	int count = 0;
};
Listener L;

bool OnlineWanted();

void Emit(const char *type, obs_data_t *d)
{
	if (L.vendor)
		obs_websocket_vendor_emit_event(L.vendor, type, d);
}

void EmitState(const char *state, const char *message = "")
{
	std::string src;
	{
		std::lock_guard<std::mutex> lock(L.m);
		L.state = state;
		src = L.sourceName;
	}
	OBSDataAutoRelease d = obs_data_create();
	obs_data_set_string(d, "state", state);
	obs_data_set_string(d, "message", message);
	obs_data_set_string(d, "source", src.c_str());
	obs_data_set_bool(d, "online", OnlineWanted());
	Emit("listen_state", d);
}

void AudioCallback(void *, obs_source_t *, const struct audio_data *audio, bool)
{
	if (!L.capturing || !audio || !audio->data[0])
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
	if (L.pending.size() > (size_t)SR * 30)
		L.pending.erase(L.pending.begin(), L.pending.end() - SR * 30);
}

/* A second listener that only knows Bible book names, numbers, "chapter" and "verse". It cannot mishear
   "verse five" as "as five", so references come through clearly. (Quotes still use the first listener.) */
VoskRecognizer *refRec = nullptr;
std::string RefGrammar()
{
	static const char *words[] = {
		"genesis", "exodus", "leviticus", "numbers", "deuteronomy", "joshua", "judges", "ruth", "samuel", "kings",
		"chronicles", "ezra", "nehemiah", "esther", "job", "psalm", "psalms", "proverbs", "ecclesiastes", "song",
		"songs", "of", "solomon", "isaiah", "jeremiah", "lamentations", "ezekiel", "daniel", "hosea", "joel", "amos",
		"obadiah", "jonah", "micah", "nahum", "habakkuk", "zephaniah", "haggai", "zechariah", "malachi", "matthew",
		"mark", "luke", "john", "acts", "romans", "corinthians", "galatians", "ephesians", "philippians",
		"colossians", "thessalonians", "timothy", "titus", "philemon", "hebrews", "james", "peter", "jude",
		"revelation", "revelations", "first", "second", "third", "one", "two", "three", "four", "five", "six",
		"seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
		"seventeen", "eighteen", "nineteen", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty",
		"ninety", "hundred", "and", "chapter", "chapters", "verse", "verses", "to", "through", "book", "the"};
	std::string g = "[";
	for (const char *w : words) {
		g += "\"";
		g += w;
		g += "\", ";
	}
	g += "\"[unk]\"]";
	return g;
}

void SendText(const std::string &t, bool final, bool ref = false);

/* ---- online listening (more accurate) ----
   The offline listener still writes words instantly while someone speaks. When they pause, the whole sentence
   is also sent to the church's server, which asks the online listener (Deepgram, taught the Bible's book names)
   to write it down. Its words replace the offline ones. If the internet is slow or down, the offline words are
   used, so nothing is ever lost. Uses the server address and key already set in Tools > CCW Studios Live. */
std::atomic<int> onlineFails{0};
std::atomic<long long> onlinePauseUntil{0};
std::atomic<bool> onlineUsed{false};
long long NowMs() { return std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
std::string LiveCfg(const char *name)
{
	config_t *c = obs_frontend_get_user_config();
	const char *v = c ? config_get_string(c, "CWLive", name) : nullptr;
	return v ? std::string(v) : std::string();
}
bool OnlineWanted()
{
	return LiveCfg("Online") != "0" && !LiveCfg("Worker").empty() && !LiveCfg("Key").empty();
}
bool OnlineNow() { return OnlineWanted() && NowMs() >= onlinePauseUntil; }
size_t Grab(char *p, size_t s, size_t n, void *u)
{
	static_cast<std::string *>(u)->append(p, s * n);
	return s * n;
}
std::string Wav(const std::vector<short> &pcm)
{
	std::string w;
	auto u32 = [&](uint32_t v) { for (int i = 0; i < 4; i++) w.push_back((char)((v >> (8 * i)) & 0xff)); };
	auto u16 = [&](uint16_t v) { w.push_back((char)(v & 0xff)); w.push_back((char)(v >> 8)); };
	const uint32_t bytes = (uint32_t)pcm.size() * 2;
	w += "RIFF"; u32(36 + bytes); w += "WAVEfmt "; u32(16); u16(1); u16(1); u32(SR); u32(SR * 2); u16(2); u16(16);
	w += "data"; u32(bytes);
	w.append(reinterpret_cast<const char *>(pcm.data()), bytes);
	return w;
}
void OnlineFinal(std::vector<short> pcm, std::string offline)
{
	std::string url = LiveCfg("Worker"), key = LiveCfg("Key"), resp, body = Wav(pcm), text;
	while (!url.empty() && url.back() == '/')
		url.pop_back();
	url += "/cw/listen";
	bool ok = false;
	if (CURL *c = curl_easy_init()) {
		curl_slist *h = curl_slist_append(nullptr, "Content-Type: audio/wav");
		h = curl_slist_append(h, ("x-cw-key: " + key).c_str());
		curl_easy_setopt(c, CURLOPT_URL, url.c_str());
		curl_easy_setopt(c, CURLOPT_HTTPHEADER, h);
		curl_easy_setopt(c, CURLOPT_POSTFIELDS, body.data());
		curl_easy_setopt(c, CURLOPT_POSTFIELDSIZE, (long)body.size());
		curl_easy_setopt(c, CURLOPT_TIMEOUT, 7L);
		curl_easy_setopt(c, CURLOPT_NOSIGNAL, 1L);
		curl_easy_setopt(c, CURLOPT_WRITEFUNCTION, Grab);
		curl_easy_setopt(c, CURLOPT_WRITEDATA, &resp);
#ifdef _WIN32
		curl_easy_setopt(c, CURLOPT_SSL_OPTIONS, (long)CURLSSLOPT_REVOKE_BEST_EFFORT);
#endif
		long code = 0;
		if (curl_easy_perform(c) == CURLE_OK) {
			curl_easy_getinfo(c, CURLINFO_RESPONSE_CODE, &code);
			if (code == 200) {
				OBSDataAutoRelease d = obs_data_create_from_json(resp.c_str());
				if (d && obs_data_get_bool(d, "ok")) {
					ok = true;
					text = obs_data_get_string(d, "text");
				}
			}
		}
		curl_slist_free_all(h);
		curl_easy_cleanup(c);
	}
	if (L.quit)
		return;
	if (ok) {
		onlineFails = 0;
		if (!onlineUsed.exchange(true))
			blog(LOG_INFO, "[CW Studio] Online listening is working");
		if (!text.empty()) {
			blog(LOG_INFO, "[CW Studio] Heard (online): %s", text.c_str());
			SendText(text, true);
		} else if (!offline.empty())
			SendText(offline, true);
	} else {
		// the internet is slow or down: use the offline words, and after three misses rest the online listener a while
		if (++onlineFails >= 3) {
			onlinePauseUntil = NowMs() + 120000;
			onlineFails = 0;
			blog(LOG_WARNING, "[CW Studio] Online listening is not reachable; offline only for 2 minutes");
		}
		SendText(offline, true);
	}
}

void SendText(const std::string &t, bool final, bool ref)
{
	if (t.empty())
		return;
	OBSDataAutoRelease d = obs_data_create();
	obs_data_set_string(d, "text", t.c_str());
	obs_data_set_bool(d, "final", final);
	obs_data_set_bool(d, "ref", ref);
	Emit("transcript", d);
}

/* The one worker thread: it does all attaching, listening and writing down. The panel's requests only
   change what is wanted, so nothing waits on anything else. */
void Work()
{
	uint64_t haveGen = 0;
	OBSWeakSource attached;
	bool listening = false;
	std::vector<float> buf;
	std::vector<short> pcm, utt;
	std::string lastPartial;
	auto lastPartialSent = std::chrono::steady_clock::now();
	size_t sinceLevel = 0;

	auto detach = [&]() {
		L.capturing = false;
		OBSSourceAutoRelease s = obs_weak_source_get_source(attached);
		if (s)
			obs_source_remove_audio_capture_callback(s, AudioCallback, nullptr);
		attached = nullptr;
		listening = false;
		buf.clear();
		utt.clear();
		lastPartial.clear();
		if (L.rec) {
			V.rec_free(L.rec);
			L.rec = nullptr;
		}
		if (refRec) {
			V.rec_free(refRec);
			refRec = nullptr;
		}
		std::lock_guard<std::mutex> lock(L.m);
		L.pending.clear();
	};

	while (!L.quit) {
		std::this_thread::sleep_for(std::chrono::milliseconds(40));

		bool want;
		std::string src;
		uint64_t gen;
		{
			std::lock_guard<std::mutex> lock(L.m);
			want = L.want;
			src = L.wantSource;
			gen = L.wantGen;
		}
		if (gen != haveGen) {
			haveGen = gen;
			detach();
			if (!want) {
				EmitState("stopped");
				continue;
			}
			{
				std::lock_guard<std::mutex> lock(L.m);
				L.sourceName = src;
			}
			std::string err;
			if (!LoadEngine(err)) {
				EmitState("error", err.c_str());
				continue;
			}
			if (!L.model) {
				EmitState("loading", "Opening the listening engine…");
				std::string conf;
				if (!GetDataFilePath("cw-vosk/model/conf/model.conf", conf)) {
					EmitState("error", "The listening engine's words are missing. Please reinstall CW Studio.");
					continue;
				}
				std::string dir = conf.substr(0, conf.find_last_of("/\\")); // .../model/conf
				dir = dir.substr(0, dir.find_last_of("/\\"));                 // .../model
#ifdef _WIN32
				std::replace(dir.begin(), dir.end(), '/', '\\');
				{
					int n = MultiByteToWideChar(CP_UTF8, 0, dir.c_str(), -1, nullptr, 0);
					std::wstring w(n > 0 ? n : 1, L'\0');
					MultiByteToWideChar(CP_UTF8, 0, dir.c_str(), -1, w.data(), n);
					wchar_t full[MAX_PATH * 4];
					DWORD fn = GetFullPathNameW(w.c_str(), MAX_PATH * 4, full, nullptr);
					if (fn > 0 && fn < MAX_PATH * 4)
						w = full;
					wchar_t shortp[MAX_PATH * 2];
					DWORD sn = GetShortPathNameW(w.c_str(), shortp, MAX_PATH * 2);
					if (sn > 0 && sn < MAX_PATH * 2) {
						char a[MAX_PATH * 2];
						int an = WideCharToMultiByte(CP_ACP, 0, shortp, -1, a, sizeof(a), nullptr, nullptr);
						if (an > 0)
							dir = a;
					}
				}
#endif
				blog(LOG_INFO, "[CW Studio] Opening listening words from '%s'", dir.c_str());
				L.model = V.model_new(dir.c_str());
				if (!L.model) {
					blog(LOG_WARNING, "[CW Studio] Listening words could not be opened");
					EmitState("error", "The listening engine could not open its words. Please reinstall CW Studio.");
					continue;
				}
			}
			L.rec = V.rec_new(L.model, (float)SR);
			if (!L.rec) {
				EmitState("error", "The listening engine could not start.");
				continue;
			}
			if (V.rec_new_grm && !refRec) {
				refRec = V.rec_new_grm(L.model, (float)SR, RefGrammar().c_str());
				blog(LOG_INFO, "[CW Studio] Reference listener %s", refRec ? "ready" : "not available");
			}
			OBSSourceAutoRelease s = obs_get_source_by_name(src.c_str());
			if (!s) {
				EmitState("error", "That microphone was not found.");
				continue;
			}
			audio_t *audio = obs_get_audio();
			uint32_t rate = audio ? audio_output_get_sample_rate(audio) : 48000;
			L.step = (double)rate / SR;
			L.acc = L.sum = 0.0;
			L.count = 0;
			attached = OBSGetWeakRef(s);
			L.capturing = true;
			obs_source_add_audio_capture_callback(s, AudioCallback, nullptr);
			listening = true;
			EmitState("listening");
			continue;
		}
		if (!listening || !L.rec)
			continue;

		{
			std::lock_guard<std::mutex> lock(L.m);
			buf.insert(buf.end(), L.pending.begin(), L.pending.end());
			L.pending.clear();
		}
		if (buf.empty())
			continue;

		// sound level for the panel's bar (about 5 times a second)
		sinceLevel += buf.size();
		if (sinceLevel >= (size_t)SR / 5) {
			sinceLevel = 0;
			double e = 0.0;
			size_t n = std::min(buf.size(), (size_t)SR / 10);
			for (size_t i = buf.size() - n; i < buf.size(); i++)
				e += (double)buf[i] * buf[i];
			OBSDataAutoRelease d = obs_data_create();
			obs_data_set_double(d, "level", std::min(1.0, std::sqrt(e / (double)n) * 6.0));
			Emit("level", d);
		}

		pcm.resize(buf.size());
		for (size_t i = 0; i < buf.size(); i++) {
			float v = std::max(-1.0f, std::min(1.0f, buf[i]));
			pcm[i] = (short)(v * 32767.0f);
		}
		buf.clear();
		utt.insert(utt.end(), pcm.begin(), pcm.end());
		if (utt.size() > (size_t)SR * 40)
			utt.erase(utt.begin(), utt.end() - SR * 40);

		if (refRec) {
			static std::string lastRefPartial;
			if (V.accept_s(refRec, pcm.data(), (int)pcm.size())) {
				std::string t = JsonText(V.result(refRec), "text");
				if (!t.empty() && t != "[unk]") {
					blog(LOG_INFO, "[CW Studio] Heard reference words: %s", t.c_str());
					SendText(t, true, true);
				}
				lastRefPartial.clear();
			} else {
				std::string p = JsonText(V.partial(refRec), "partial");
				if (!p.empty() && p != lastRefPartial) {
					lastRefPartial = p;
					SendText(p, false, true);
				}
			}
		}
		if (V.accept_s(L.rec, pcm.data(), (int)pcm.size())) {
			// a pause: the sentence is complete
			std::string t = JsonText(V.result(L.rec), "text");
			if (!t.empty())
				blog(LOG_INFO, "[CW Studio] Heard: %s", t.c_str());
			if (!t.empty() && utt.size() > (size_t)SR * 4 / 10 && OnlineNow())
				std::thread(OnlineFinal, std::move(utt), t).detach(); // the more accurate words follow in a moment
			else
				SendText(t, true);
			utt.clear();
			lastPartial.clear();
		} else {
			std::string p = JsonText(V.partial(L.rec), "partial");
			auto now = std::chrono::steady_clock::now();
			if (!p.empty() && p != lastPartial && now - lastPartialSent > std::chrono::milliseconds(150)) {
				lastPartial = p;
				lastPartialSent = now;
				SendText(p, false);
			}
		}
	}
	detach();
	if (L.model) {
		V.model_free(L.model);
		L.model = nullptr;
	}
}

void Want(bool want, const std::string &src)
{
	std::lock_guard<std::mutex> lock(L.m);
	L.want = want;
	if (want)
		L.wantSource = src;
	L.wantGen++;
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
	std::lock_guard<std::mutex> lock(L.m);
	obs_data_set_string(res, "state", L.state.c_str());
	obs_data_set_string(res, "source", L.sourceName.c_str());
	obs_data_set_bool(res, "online", OnlineWanted());
}

void ReqStart(obs_data_t *req, obs_data_t *res, void *)
{
	std::string name = obs_data_get_string(req, "source");
	OBSSourceAutoRelease s = obs_get_source_by_name(name.c_str());
	if (!s) {
		obs_data_set_bool(res, "ok", false);
		obs_data_set_string(res, "message", "That microphone was not found.");
		return;
	}
	Want(true, name);
	obs_data_set_bool(res, "ok", true);
}

void ReqStop(obs_data_t *, obs_data_t *res, void *)
{
	Want(false, "");
	obs_data_set_bool(res, "ok", true);
}

void ReqOpenLook(obs_data_t *, obs_data_t *res, void *)
{
	if (CWOpenLookEditorFn)
		QMetaObject::invokeMethod(qApp, []() { CWOpenLookEditorFn(); }, Qt::QueuedConnection);
	obs_data_set_bool(res, "ok", CWOpenLookEditorFn != nullptr);
}

void ReqCloseLook(obs_data_t *, obs_data_t *res, void *)
{
	if (CWCloseLookEditorFn)
		QMetaObject::invokeMethod(qApp, []() { CWCloseLookEditorFn(); }, Qt::QueuedConnection);
	obs_data_set_bool(res, "ok", true);
}

void FrontendEvent(enum obs_frontend_event e, void *)
{
	if (e == OBS_FRONTEND_EVENT_EXIT)
		CWListenShutdown();
}


} // namespace

void (*CWOpenLookEditorFn)() = nullptr;
void (*CWCloseLookEditorFn)() = nullptr;

void CWListenInit()
{
	L.vendor = obs_websocket_register_vendor("cwstudio");
	if (!L.vendor) {
		blog(LOG_WARNING, "[CW Studio] Offline listening: the built-in link is not available");
		return;
	}
	obs_websocket_vendor_register_request(L.vendor, "listen_sources", ReqSources, nullptr);
	obs_websocket_vendor_register_request(L.vendor, "listen_start", ReqStart, nullptr);
	obs_websocket_vendor_register_request(L.vendor, "listen_stop", ReqStop, nullptr);
	obs_websocket_vendor_register_request(L.vendor, "open_look_editor", ReqOpenLook, nullptr);
	obs_websocket_vendor_register_request(L.vendor, "close_look_editor", ReqCloseLook, nullptr);
	CWPhoneInit(L.vendor);
	obs_frontend_add_event_callback(FrontendEvent, nullptr);
	L.quit = false;
	L.worker = std::thread(Work);
	blog(LOG_INFO, "[CW Studio] Offline listening ready");
}

void CWListenShutdown()
{
	CWPhoneShutdown();
	L.quit = true;
	if (L.worker.joinable())
		L.worker.join();
}
