#include "CWExtras.hpp"

/* After a recording stops, CW Studio offers to send it to CCW Host as a draft that viewers cannot see,
   so the media team can check it, cut it, give it a picture and publish it.
   It makes a 720p copy first (unless "Original quality" is chosen in Tools > CCW Studios Live), takes a picture
   from it, and uploads both in pieces through the church's server, which keeps them in the free video storage.
   The recording on this computer is never changed or deleted. */

#include <obs.hpp>
#include <obs-frontend-api.h>
#include <util/config-file.h>
#include <util/platform.h>
#include <utility/platform.hpp>

#include <QDateTime>
#include <QDialog>
#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QHBoxLayout>
#include <QLabel>
#include <QMessageBox>
#include <QMetaObject>
#include <QPointer>
#include <QProcess>
#include <QProgressBar>
#include <QPushButton>
#include <QRegularExpression>
#include <QTimer>
#include <QVBoxLayout>
#include <QWidget>

#include <curl/curl.h>
#include <algorithm>
#include <atomic>
#include <chrono>
#include <memory>
#include <string>
#include <thread>
#include <vector>

QString CWWorkDir(); // in CWLive.cpp

namespace {

QObject *R = nullptr;
std::atomic<bool> running{false}, stopNow{false};
QPointer<QDialog> win;
QPointer<QLabel> label;
QPointer<QProgressBar> bar;
QPointer<QPushButton> stopBtn;

QWidget *Main() { return static_cast<QWidget *>(obs_frontend_get_main_window()); }
QString Cfg(const char *name, const char *def = "")
{
	config_t *c = obs_frontend_get_user_config();
	const char *v = c ? config_get_string(c, "CWLive", name) : nullptr;
	return QString::fromUtf8(v && *v ? v : def);
}
QString Tool(const char *name)
{
	std::string p;
	if (GetDataFilePath((std::string("cw-live/") + name + ".exe").c_str(), p) || GetDataFilePath((std::string("cw-live/") + name).c_str(), p))
		return QString::fromStdString(p);
	return QString();
}

void Show(const QString &text, int pct, bool finished = false)
{
	QMetaObject::invokeMethod(
		R,
		[text, pct, finished]() {
			if (label)
				label->setText(text);
			if (bar) {
				bar->setVisible(pct >= 0);
				if (pct >= 0)
					bar->setValue(pct);
			}
			if (stopBtn && finished)
				stopBtn->setText("Close");
		},
		Qt::QueuedConnection);
}

size_t Grab(char *p, size_t s, size_t n, void *u)
{
	static_cast<std::string *>(u)->append(p, s * n);
	return s * n;
}

// one message to the church's server; returns the reply (empty if it failed)
std::string Post(const std::string &path, const std::string &body, const char *type, bool withKey, long timeout = 60)
{
	QString base = Cfg("Worker");
	while (base.endsWith('/'))
		base.chop(1);
	const std::string url = base.toStdString() + path, key = Cfg("Key").toStdString();
	std::string resp;
	if (CURL *c = curl_easy_init()) {
		curl_slist *h = curl_slist_append(nullptr, (std::string("Content-Type: ") + type).c_str());
		if (withKey)
			h = curl_slist_append(h, ("x-cw-key: " + key).c_str());
		curl_easy_setopt(c, CURLOPT_URL, url.c_str());
		curl_easy_setopt(c, CURLOPT_HTTPHEADER, h);
		curl_easy_setopt(c, CURLOPT_POSTFIELDS, body.data());
		curl_easy_setopt(c, CURLOPT_POSTFIELDSIZE_LARGE, (curl_off_t)body.size());
		curl_easy_setopt(c, CURLOPT_TIMEOUT, timeout);
		curl_easy_setopt(c, CURLOPT_NOSIGNAL, 1L);
		curl_easy_setopt(c, CURLOPT_WRITEFUNCTION, Grab);
		curl_easy_setopt(c, CURLOPT_WRITEDATA, &resp);
#ifdef _WIN32
		curl_easy_setopt(c, CURLOPT_SSL_OPTIONS, (long)CURLSSLOPT_REVOKE_BEST_EFFORT);
#endif
		long code = 0;
		if (curl_easy_perform(c) != CURLE_OK)
			resp.clear();
		curl_easy_getinfo(c, CURLINFO_RESPONSE_CODE, &code);
		if (code != 200)
			resp.clear();
		curl_slist_free_all(h);
		curl_easy_cleanup(c);
	}
	return resp;
}

std::string Esc(const QString &s)
{
	QString o = s;
	o.replace("\\", "\\\\").replace("\"", "\\\"");
	return o.toStdString();
}

struct Sent {
	bool ok = false;
	std::string store, key, error;
	long long size = 0;
};

// uploads one file in pieces; with "doc", the server then adds it to CCW Host as a draft
Sent Upload(const QString &path, const char *kind, const QString &ext, const QString &type, int pctFrom, int pctTo,
	    const std::string &docJson = "")
{
	Sent out;
	QFile f(path);
	if (!f.open(QIODevice::ReadOnly)) {
		out.error = "could not open the file";
		return out;
	}
	const long long size = f.size();
	const std::string start = "{\"size\":" + std::to_string(size) + ",\"kind\":\"" + kind + "\",\"ext\":\"" +
				  ext.toStdString() + "\",\"type\":\"" + type.toStdString() + "\"}";
	const std::string sr = Post("/cw/up/start", start, "application/json", true);
	OBSDataAutoRelease s = obs_data_create_from_json(sr.c_str());
	if (!s || !obs_data_get_bool(s, "ok")) {
		const std::string e = s ? obs_data_get_string(s, "error") : "";
		out.error = e == "full" ? "the free video space is full" : e.empty() ? "the server could not be reached" : e;
		return out;
	}
	const std::string tok = obs_data_get_string(s, "tok");
	const long long part = obs_data_get_int(s, "part");
	char *etok = curl_easy_escape(nullptr, tok.c_str(), (int)tok.size());
	const std::string partBase = std::string("/tv/up/part?t=") + etok + "&n=";
	curl_free(etok);
	std::string parts = "[";
	const long long n = (size + part - 1) / part;
	const qint64 t0 = QDateTime::currentMSecsSinceEpoch();
	for (long long i = 0; i < n; i++) {
		if (stopNow)
			break;
		f.seek(i * part);
		const QByteArray chunk = f.read(part);
		std::string etag;
		for (int tr = 0; tr < 5 && etag.empty() && !stopNow; tr++) {
			const std::string r = Post(partBase + std::to_string(i + 1), std::string(chunk.constData(), chunk.size()),
						   "application/octet-stream", false, 600);
			OBSDataAutoRelease pr = obs_data_create_from_json(r.c_str());
			if (pr && obs_data_get_bool(pr, "ok"))
				etag = obs_data_get_string(pr, "etag");
			else
				std::this_thread::sleep_for(std::chrono::seconds(5 * (tr + 1)));
		}
		if (etag.empty()) {
			if (!stopNow)
				out.error = "the internet stopped while sending";
			break;
		}
		parts += (i ? "," : "") + std::string("{\"n\":") + std::to_string(i + 1) + ",\"etag\":\"" + etag + "\"}";
		const double done = double(i + 1) / double(n);
		const qint64 el = QDateTime::currentMSecsSinceEpoch() - t0;
		const int left = (int)(el / done * (1.0 - done) / 60000.0);
		if (pctTo - pctFrom > 20)
			Show(QString("Sending to CCW Host… %1%  ·  about %2 left. You can keep using CW Studio.")
				     .arg((int)(done * 100))
				     .arg(left < 1 ? QString("a minute") : QString::number(left) + " min"),
			     pctFrom + (int)((pctTo - pctFrom) * done));
	}
	parts += "]";
	if (!out.error.empty() || stopNow) {
		Post("/cw/up/done", "{\"tok\":\"" + tok + "\",\"abort\":true}", "application/json", true);
		if (out.error.empty())
			out.error = "stopped";
		return out;
	}
	const std::string fin = "{\"tok\":\"" + tok + "\",\"parts\":" + parts + (docJson.empty() ? "" : ",\"doc\":true," + docJson) + "}";
	const std::string dr = Post("/cw/up/done", fin, "application/json", true, 120);
	OBSDataAutoRelease d = obs_data_create_from_json(dr.c_str());
	if (!d || !obs_data_get_bool(d, "ok")) {
		out.error = d ? obs_data_get_string(d, "error") : "the server did not finish";
		if (out.error.empty())
			out.error = "the server did not finish";
		return out;
	}
	out.ok = true;
	out.store = obs_data_get_string(d, "store");
	out.key = obs_data_get_string(d, "key");
	out.size = size;
	return out;
}

// runs FFmpeg; reports progress from its own "out_time" lines; returns true if it finished well
bool RunFF(const QStringList &args, double dur, int pctFrom, int pctTo, const QString &what)
{
	QProcess p;
	p.setProcessChannelMode(QProcess::SeparateChannels);
#ifdef _WIN32
	p.setCreateProcessArgumentsModifier([](QProcess::CreateProcessArguments *a) { a->flags |= 0x08000000; /* no window */ });
#endif
	p.start(Tool("ffmpeg"), QStringList{"-hide_banner", "-nostats", "-progress", "pipe:1", "-y"} + args);
	if (!p.waitForStarted(10000))
		return false;
	QByteArray line;
	while (!p.waitForFinished(500)) {
		if (stopNow) {
			p.kill();
			p.waitForFinished(3000);
			return false;
		}
		for (const QByteArray &l : p.readAllStandardOutput().split('\n')) {
			if (l.startsWith("out_time_us=") && dur > 0) {
				const double t = l.mid(12).toDouble() / 1e6;
				const int pct = pctFrom + (int)((pctTo - pctFrom) * std::min(1.0, t / dur));
				Show(what + QString(" %1%").arg((int)(std::min(1.0, t / dur) * 100)), pct);
			}
		}
		p.readAllStandardError();
	}
	return p.exitStatus() == QProcess::NormalExit && p.exitCode() == 0;
}

double Duration(const QString &file)
{
	QProcess p;
#ifdef _WIN32
	p.setCreateProcessArgumentsModifier([](QProcess::CreateProcessArguments *a) { a->flags |= 0x08000000; });
#endif
	p.start(Tool("ffmpeg"), {"-hide_banner", "-i", file});
	p.waitForFinished(30000);
	const QString err = QString::fromUtf8(p.readAllStandardError());
	const QRegularExpressionMatch m = QRegularExpression("Duration: (\\d+):(\\d+):(\\d+\\.?\\d*)").match(err);
	return m.hasMatch() ? m.captured(1).toDouble() * 3600 + m.captured(2).toDouble() * 60 + m.captured(3).toDouble() : 0;
}

void Pipeline(QString src)
{
	const QFileInfo fi(src);
	// wait until CW Studio has finished writing the file
	qint64 last = -1;
	for (int i = 0; i < 30 && !stopNow; i++) {
		const qint64 now = QFileInfo(src).size();
		if (now > 0 && now == last)
			break;
		last = now;
		std::this_thread::sleep_for(std::chrono::seconds(1));
	}
	const QString tmp = CWWorkDir() + "/cw-send";
	QDir().mkpath(tmp);
	const QString out = tmp + "/recording.mp4", pic = tmp + "/picture.jpg";
	QFile::remove(out);
	QFile::remove(pic);
	const double dur = Duration(src);
	bool made = false;
	if (Cfg("RecQ", "720") == "orig") {
		Show("Getting the recording ready…", 2);
		made = RunFF({"-i", src, "-map", "0:v:0", "-map", "0:a?", "-c", "copy", "-movflags", "+faststart", out}, dur, 2, 10,
			     "Getting the recording ready…");
	} else {
		// a 720p copy: the graphics card does it quickly when it can, otherwise the processor
		for (const char *enc : {"h264_nvenc", "h264_qsv", "h264_amf", "libx264"}) {
			if (stopNow)
				break;
			QStringList a{"-i", src, "-map", "0:v:0", "-map", "0:a?", "-vf", "scale=-2:'min(720,ih)'", "-c:v", enc};
			if (QString(enc) == "libx264")
				a << "-preset" << "veryfast" << "-crf" << "23";
			else
				a << "-b:v" << "2500k" << "-maxrate" << "3000k" << "-bufsize" << "5000k";
			a << "-pix_fmt" << "yuv420p" << "-c:a" << "aac" << "-b:a" << "128k" << "-movflags" << "+faststart" << out;
			made = RunFF(a, dur, 2, 40, "Making a 720p copy (saves space and data)…");
			if (made)
				break;
			QFile::remove(out);
		}
	}
	if (!made || stopNow) {
		Show(stopNow ? "Stopped. The recording on this computer is kept as it is." : "Could not prepare the recording. It is kept on this computer.", -1, true);
		running = false;
		return;
	}
	const int p0 = Cfg("RecQ", "720") == "orig" ? 10 : 40;
	// a picture for CCW Host, from a tenth of the way in
	RunFF({"-ss", QString::number(dur > 0 ? dur * 0.1 : 5, 'f', 1), "-i", out, "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "3", pic}, 0, p0, p0, "");
	std::string th;
	if (QFile::exists(pic)) {
		const Sent t = Upload(pic, "jpg", "jpg", "image/jpeg", p0, p0);
		if (t.ok)
			th = ",\"th\":{\"store\":\"" + t.store + "\",\"key\":\"" + t.key + "\",\"size\":" + std::to_string(t.size) + "}";
	}
	QDateTime when = fi.birthTime().isValid() ? fi.birthTime() : fi.lastModified().addSecs(-(qint64)dur);
	const QString title = "Recording · " + when.toString("ddd d MMM yyyy, h:mm ap");
	const std::string doc = "\"title\":\"" + Esc(title) + "\",\"at\":\"" + when.toUTC().toString(Qt::ISODate).toStdString() +
				"\",\"dur\":" + std::to_string((long long)dur) + th;
	const Sent v = Upload(out, "mp4", "mp4", "video/mp4", p0, 100, doc);
	QFile::remove(out);
	QFile::remove(pic);
	if (v.ok) {
		Show("Sent ✓  It is waiting in CCW Host > Library as a draft (viewers cannot see it yet).\n"
		     "Check it there, give it a title and picture, then switch on \"Visible to viewers\".",
		     100, true);
		blog(LOG_INFO, "[CW Studio] Recording sent to CCW Host: %s", fi.fileName().toUtf8().constData());
	} else {
		Show(QString::fromStdString(v.error == "stopped" ? "Stopped. The recording on this computer is kept as it is."
								 : "Not sent: " + v.error + ". The recording is kept on this computer; "
								   "you can upload it in CCW Host instead."),
		     -1, true);
	}
	running = false;
}

void OpenWindow()
{
	if (win) {
		win->show();
		win->raise();
		return;
	}
	win = new QDialog(Main());
	win->setWindowTitle("Sending the recording to CCW Host");
	win->setMinimumWidth(460);
	win->setAttribute(Qt::WA_DeleteOnClose);
	auto *v = new QVBoxLayout(win);
	label = new QLabel("Starting…");
	label->setWordWrap(true);
	v->addWidget(label);
	bar = new QProgressBar();
	bar->setRange(0, 100);
	v->addWidget(bar);
	auto *row = new QHBoxLayout();
	auto *hide = new QPushButton("Hide (keeps sending)");
	stopBtn = new QPushButton("Stop");
	row->addStretch();
	row->addWidget(hide);
	row->addWidget(stopBtn);
	v->addLayout(row);
	QObject::connect(hide, &QPushButton::clicked, win, [&]() { win->hide(); });
	QObject::connect(stopBtn, &QPushButton::clicked, win, [&]() {
		if (running)
			stopNow = true;
		else
			win->close();
	});
	win->show();
}

void Offer(const QString &file)
{
	if (running || Cfg("SendRec", "1") == "0" || Cfg("Worker").isEmpty() || Cfg("Key").isEmpty() || Tool("ffmpeg").isEmpty())
		return;
	QMessageBox box(Main());
	box.setWindowTitle("Send to CCW Host?");
	box.setIcon(QMessageBox::Question);
	box.setText("Send this recording to CCW Host?");
	box.setInformativeText(QFileInfo(file).fileName() +
			       "\n\nIt goes in as a draft that viewers cannot see, so the media team can check it, cut it and "
			       "publish it. The recording on this computer stays as it is.");
	QPushButton *yes = box.addButton("Send to CCW Host", QMessageBox::AcceptRole);
	box.addButton("Not this time", QMessageBox::RejectRole);
	box.setDefaultButton(yes);
	box.exec();
	if (box.clickedButton() != yes)
		return;
	running = true;
	stopNow = false;
	OpenWindow();
	std::thread(Pipeline, file).detach();
}

void Event(enum obs_frontend_event e, void *)
{
	if (e == OBS_FRONTEND_EVENT_RECORDING_STOPPED) {
		char *p = obs_frontend_get_last_recording();
		const QString file = p ? QString::fromUtf8(p) : QString();
		bfree(p);
		if (!file.isEmpty())
			QTimer::singleShot(1500, R, [file]() { Offer(file); });
	} else if (e == OBS_FRONTEND_EVENT_EXIT) {
		stopNow = true;
	}
}

} // namespace

void CWRecordInit()
{
	R = new QObject();
	obs_frontend_add_event_callback(Event, nullptr);
}
