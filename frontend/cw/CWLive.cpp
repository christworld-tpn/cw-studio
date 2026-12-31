#include "CWLive.hpp"
#include "CWPush.hpp"

#include <obs.hpp>
#include <obs-frontend-api.h>
#include <util/config-file.h>
#include <util/platform.h>
#include <utility/platform.hpp>

#include <QAction>
#include <QCheckBox>
#include <QComboBox>
#include <QDateTime>
#include <QDesktopServices>
#include <QDialog>
#include <QDialogButtonBox>
#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QFormLayout>
#include <QHostAddress>
#include <QJsonDocument>
#include <QJsonObject>
#include <QLabel>
#include <QLineEdit>
#include <QNetworkAccessManager>
#include <QNetworkInterface>
#include <QNetworkReply>
#include <QNetworkRequest>
#include <QPointer>
#include <QProcess>
#include <QRegularExpression>
#include <QTcpServer>
#include <QTcpSocket>
#include <QTimer>
#include <QUrl>
#include <QVBoxLayout>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#endif

#include <curl/curl.h>
#include <QCoreApplication>
#include <functional>
#include <memory>
#include <string>
#include <thread>

int GetAppConfigPath(char *path, size_t size, const char *name); // CW Studio's own settings folder (on D: in portable mode)
// CW Studio's working files (live pieces, copies for CCW Host) live beside its settings, not in Windows' temporary folder,
// so a computer that keeps CW Studio on another drive keeps all of its work there too
QString CWWorkDir()
{
	char p[1024];
	QString d = GetAppConfigPath(p, sizeof(p), "cw-studio/cw-work") > 0 ? QString::fromUtf8(p) : QDir::tempPath();
	QDir().mkpath(d);
	return d;
}

namespace {

const char *SEC = "CWLive";
const quint16 WEB_PORT = 18990; // the tiny web server that hands out the video pieces (this computer only)

/* settings (kept with CW Studio's own settings) */
config_t *Cfg() { return obs_frontend_get_user_config(); }
QString Get(const char *name, const char *def = "")
{
	const char *v = Cfg() ? config_get_string(Cfg(), SEC, name) : nullptr;
	return QString::fromUtf8(v && *v ? v : def);
}
void Set(const char *name, const QString &v)
{
	if (!Cfg())
		return;
	config_set_string(Cfg(), SEC, name, v.toUtf8().constData());
	config_save_safe(Cfg(), "tmp", nullptr);
}
// here = this computer runs the service and the live server; serve = live server for another computer;
// send = this computer sends its stream to the live server on another computer; off = not used
QString Role() { return Get("Role", "here"); }
int Port()
{
	int p = Get("Port", "1935").toInt();
	return p > 0 && p < 65536 ? p : 1935;
}

struct Live {
	QObject *root = nullptr;
	QProcess *ff = nullptr, *cf = nullptr, *cp = nullptr;
	QTcpServer *web = nullptr;
	QNetworkAccessManager *net = nullptr;
	QTimer *beat = nullptr;
	QString dir, url, picture, lastErr, enc, encName, check;
	bool receiving = false, quitting = false, told = false, workerOk = false, checking = false;
	int tellBase = 0;
	qint64 lastTold = 0;
} L;

QString FindTool(const char *name)
{
	std::string p;
	if (GetDataFilePath((std::string("cw-live/") + name).c_str(), p))
		return QString::fromStdString(p);
	return QString();
}

void HideWindow(QProcess *p)
{
#ifdef _WIN32
	p->setCreateProcessArgumentsModifier(
		[](QProcess::CreateProcessArguments *a) { a->flags |= CREATE_NO_WINDOW; });
#else
	(void)p;
#endif
}

// the church's own tunnel is used only when someone set one up; otherwise CW Studio sends the video out itself
bool OwnTunnel() { return !Get("TunnelToken").trimmed().isEmpty() && !Get("TunnelURL").trimmed().isEmpty(); }
bool Online()
{
	return L.receiving && QFile::exists(L.dir + "/master.m3u8") && (OwnTunnel() || CWPushStatus().ready);
}

/* a secure (https) message to the worker, using the same connection library CW Studio uses for its other
   online features (Qt's own one has no secure connection part on Windows: "TLS initialization failed") */
size_t Collect(char *p, size_t s, size_t n, void *u)
{
	static_cast<std::string *>(u)->append(p, s * n);
	return s * n;
}
void PostJson(const std::string &url, const std::string &body, std::function<void(bool, std::string)> done)
{
	std::thread([url, body, done]() {
		bool ok = false;
		std::string err = "could not start", resp;
		if (CURL *c = curl_easy_init()) {
			curl_slist *h = curl_slist_append(nullptr, "Content-Type: application/json");
			curl_easy_setopt(c, CURLOPT_URL, url.c_str());
			curl_easy_setopt(c, CURLOPT_HTTPHEADER, h);
			curl_easy_setopt(c, CURLOPT_POSTFIELDS, body.c_str());
			curl_easy_setopt(c, CURLOPT_POSTFIELDSIZE, (long)body.size());
			curl_easy_setopt(c, CURLOPT_TIMEOUT, 20L);
			curl_easy_setopt(c, CURLOPT_NOSIGNAL, 1L);
			curl_easy_setopt(c, CURLOPT_WRITEFUNCTION, Collect);
			curl_easy_setopt(c, CURLOPT_WRITEDATA, &resp);
#ifdef CURLSSLOPT_REVOKE_BEST_EFFORT
			curl_easy_setopt(c, CURLOPT_SSL_OPTIONS, (long)CURLSSLOPT_REVOKE_BEST_EFFORT);
#endif
			const CURLcode r = curl_easy_perform(c);
			long code = 0;
			curl_easy_getinfo(c, CURLINFO_RESPONSE_CODE, &code);
			ok = r == CURLE_OK && code >= 200 && code < 300;
			if (r != CURLE_OK)
				err = curl_easy_strerror(r);
			else if (!ok) {
				const QJsonObject o = QJsonDocument::fromJson(QByteArray::fromStdString(resp)).object();
				err = o.value("error").toString().toStdString();
				if (err.empty())
					err = "answer " + std::to_string(code);
			}
			curl_slist_free_all(h);
			curl_easy_cleanup(c);
		}
		QMetaObject::invokeMethod(
			qApp, [ok, err, done]() { done(ok, err); }, Qt::QueuedConnection);
	}).detach();
}

/* tell the CCW Studios server where the video is and whether the service is live */
void Tell(bool force = false)
{
	const QString worker = Get("Worker").trimmed(), key = Get("Key").trimmed();
	if (worker.isEmpty() || key.isEmpty())
		return;
	const bool on = Online() && !L.url.isEmpty();
	const qint64 now = QDateTime::currentMSecsSinceEpoch();
	// while live: every 20 seconds. Not live: only when that changes, so a second computer stays quiet
	if (!force && on == L.told && (!on || now - L.lastTold < 20000))
		return;
	L.told = on;
	L.lastTold = now;
	QJsonObject o{{"key", key}, {"url", L.url}, {"on", on}, {"picture", L.picture}};
	const QString other = CWOtherBase(worker);
	const QString at = L.tellBase % 2 && !other.isEmpty() ? other + "/tv/hls/put/in" : worker + "/tv/live-in";
	PostJson(at.toStdString(), QJsonDocument(o).toJson(QJsonDocument::Compact).toStdString(),
		 [](bool ok, std::string err) {
			 if (!L.root)
				 return;
			 if (!ok) {
				 const QString e = QString::fromStdString(err);
				 L.lastErr = e == "wrong live key"
						     ? "The live key is not the same as the one in Cloudflare. Type it again."
						     : "Could not reach the CCW Studios server: " + e;
				 L.told = !L.told; // try again on the next beat
				 if (e != "wrong live key")
					 L.tellBase++; // by the other address, in case this network blocks one
			 } else {
				 L.lastErr.clear();
				 L.workerOk = true;
			 }
		 });
}

/* ---------- the receiver: original picture as it is, plus 480p and 360p ---------- */
void StartReceiver();
void ClearPieces()
{
	QDir d(L.dir);
	if (d.exists())
		d.removeRecursively();
	for (const char *s : {"orig", "480", "360"})
		QDir().mkpath(L.dir + "/" + s);
}
void StartCopies();
QString Exe()
{
	const QString e = FindTool("ffmpeg.exe");
	return e.isEmpty() ? FindTool("ffmpeg") : e;
}
/* the list phones read first: the original, plus the smaller copies once they exist */
void WriteMaster()
{
	if (!L.receiving)
		return;
	int w = 1920, h = 1080;
	const QStringList wh = L.picture.split('x');
	if (wh.size() == 2 && wh[0].toInt() > 0) {
		w = wh[0].toInt();
		h = wh[1].toInt();
	}
	const int bw = h >= 2160 ? 16000000 : h >= 1440 ? 9000000 : h >= 1080 ? 6500000 : h >= 720 ? 3000000 : 1500000;
	const bool copies = QFile::exists(L.dir + "/480/index.m3u8") && QFile::exists(L.dir + "/360/index.m3u8");
	QString m = "#EXTM3U\n#EXT-X-VERSION:6\n#EXT-X-INDEPENDENT-SEGMENTS\n";
	m += QString("#EXT-X-STREAM-INF:BANDWIDTH=%1,RESOLUTION=%2x%3\norig/index.m3u8\n").arg(bw).arg(w).arg(h);
	if (copies)
		m += "#EXT-X-STREAM-INF:BANDWIDTH=1300000,RESOLUTION=854x480\n480/index.m3u8\n"
		     "#EXT-X-STREAM-INF:BANDWIDTH=750000,RESOLUTION=640x360\n360/index.m3u8\n";
	const QByteArray now = m.toUtf8();
	QFile old(L.dir + "/master.m3u8");
	if (old.open(QIODevice::ReadOnly) && old.readAll() == now)
		return;
	old.close();
	QFile f(L.dir + "/master.tmp");
	if (f.open(QIODevice::WriteOnly)) {
		f.write(now);
		f.close();
		QFile::remove(L.dir + "/master.m3u8");
		QFile::rename(L.dir + "/master.tmp", L.dir + "/master.m3u8");
	}
}

/* ---------- part 1, the receiver: passes the original straight through, never slowed down by the copies ---------- */
void StartReceiver()
{
	if (L.quitting || L.ff)
		return;
	const QString exe = Exe();
	if (exe.isEmpty()) {
		L.lastErr = "The live receiver (ffmpeg) is missing from CW Studio's folder.";
		return;
	}
	ClearPieces();
	const QString host = Role() == "serve" ? "0.0.0.0" : "127.0.0.1";
	const QString in = QString("rtmp://%1:%2/live/cw").arg(host).arg(Port());
	QStringList a{"-hide_banner", "-nostats", "-loglevel", "info", "-listen", "1", "-i", in,
		      // the original, exactly as CW Studio sends it
		      "-map", "0:v:0", "-map", "0:a:0?", "-c", "copy", "-f", "hls", "-hls_time", "4", "-hls_list_size", "8",
		      "-hls_flags", "delete_segments+independent_segments+temp_file", "-hls_delete_threshold", "12",
		      "-hls_segment_filename", L.dir + "/orig/s%05d.ts", L.dir + "/orig/index.m3u8",
		      // a copy handed to part 2 over the computer's own network: if part 2 is slow it simply misses
		      // some of it, and the original is not held back
		      "-map", "0:v:0", "-map", "0:a:0?", "-c", "copy", "-f", "mpegts", "udp://127.0.0.1:19100?pkt_size=1316"};
	L.ff = new QProcess(L.root);
	HideWindow(L.ff);
	L.ff->setProcessChannelMode(QProcess::MergedChannels);
	QObject::connect(L.ff, &QProcess::readyRead, L.root, []() {
		if (!L.ff)
			return;
		const QString out = QString::fromUtf8(L.ff->readAll());
		const bool started = out.contains("Input #0") && !L.receiving;
		// the size of the picture CW Studio sends (the first video line of the input)
		const int in = out.indexOf("Input #0"), outAt = out.indexOf("Output #0");
		if (in >= 0) {
			static const QRegularExpression pic("Video: [^\\n]*?(\\d{3,5}x\\d{3,5})");
			auto m = pic.match(out.mid(in, outAt > in ? outAt - in : -1));
			if (m.hasMatch())
				L.picture = m.captured(1);
		}
		if (started) {
			L.receiving = true;
			blog(LOG_INFO, "[CW Studio] Live: receiving the stream (%s)", L.picture.toUtf8().constData());
			WriteMaster();
			if (!OwnTunnel()) {
				CWPushStart(L.dir, Get("Worker").trimmed(), Get("Key").trimmed());
				L.url = "r2:" + CWPushStatus().id;
			}
			QTimer::singleShot(800, L.root, []() { StartCopies(); });
		}
		QTimer::singleShot(6000, L.root, []() { Tell(); });
	});
	QObject::connect(L.ff, &QProcess::finished, L.root, [](int, QProcess::ExitStatus) {
		const bool was = L.receiving;
		L.receiving = false;
		CWPushStop();
		L.picture.clear();
		L.ff->deleteLater();
		L.ff = nullptr;
		if (L.cp) {
			L.cp->disconnect();
			L.cp->kill();
			L.cp->deleteLater();
			L.cp = nullptr;
		}
		if (was) {
			blog(LOG_INFO, "[CW Studio] Live: the stream stopped");
			Tell(true);
		}
		if (!L.quitting)
			QTimer::singleShot(1000, L.root, []() { StartReceiver(); }); // ready for the next service
	});
	L.ff->start(exe, a);
}

/* ---------- part 2, the smaller copies (480p, 360p) for weak phone data ----------
   Made by the computer's graphics chip when it has one (much lighter), otherwise by the processor
   with the fastest setting. */
void FindEncoder()
{
	const QString exe = Exe();
	if (exe.isEmpty())
		return;
	struct Try {
		const char *enc, *name;
	};
	static const Try tries[] = {{"h264_nvenc", "the NVIDIA graphics chip"},
				    {"h264_qsv", "the Intel graphics chip"},
				    {"h264_amf", "the AMD graphics chip"}};
	auto *p = new QProcess(L.root);
	HideWindow(p);
	auto i = std::make_shared<int>(0);
	auto next = std::make_shared<std::function<void()>>();
	*next = [p, i, next, exe]() {
		if (*i >= 3) {
			L.enc = "libx264";
			L.encName = "the processor";
			p->deleteLater();
			blog(LOG_INFO, "[CW Studio] Live: smaller copies made by the processor");
			return;
		}
		p->start(exe, {"-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=black:s=854x480:r=30", "-frames:v",
			       "20", "-c:v", tries[*i].enc, "-f", "null", "-"});
	};
	QObject::connect(p, &QProcess::finished, L.root, [p, i, next](int code, QProcess::ExitStatus st) {
		if (code == 0 && st == QProcess::NormalExit) {
			L.enc = tries[*i].enc;
			L.encName = tries[*i].name;
			p->deleteLater();
			blog(LOG_INFO, "[CW Studio] Live: smaller copies made by %s", L.encName.toUtf8().constData());
			return;
		}
		++*i;
		(*next)();
	});
	(*next)();
}
void StartCopies()
{
	if (L.quitting || L.cp || !L.receiving)
		return;
	const QString exe = Exe(), enc = L.enc.isEmpty() ? "libx264" : L.enc;
	QStringList a{"-hide_banner", "-nostats", "-loglevel", "error", "-fflags", "+genpts+discardcorrupt",
		      "-i", "udp://127.0.0.1:19100?fifo_size=5000000&overrun_nonfatal=1&timeout=10000000",
		      "-filter_complex", "[0:v]split=2[a][b];[a]scale=-2:480[v1];[b]scale=-2:360[v2]",
		      "-map", "[v1]", "-map", "[v2]", "-map", "0:a:0?", "-map", "0:a:0?", "-c:v", enc};
	if (enc == "libx264")
		a << "-preset" << "ultrafast" << "-tune" << "zerolatency";
	else if (enc == "h264_nvenc")
		a << "-preset" << "p1";
	else if (enc == "h264_amf")
		a << "-quality" << "speed";
	else if (enc == "h264_qsv")
		a << "-preset" << "veryfast";
	a << "-b:v:0" << "1100k" << "-maxrate:v:0" << "1200k" << "-bufsize:v:0" << "2200k"
	  << "-b:v:1" << "600k" << "-maxrate:v:1" << "650k" << "-bufsize:v:1" << "1200k"
	  << "-g" << "60" << "-pix_fmt" << "yuv420p" << "-c:a" << "copy"
	  << "-f" << "hls" << "-hls_time" << "4" << "-hls_list_size" << "8"
	  << "-hls_flags" << "delete_segments+independent_segments+temp_file" << "-hls_delete_threshold" << "12"
	  << "-var_stream_map" << "v:0,a:0,name:480 v:1,a:1,name:360"
	  << "-hls_segment_filename" << L.dir + "/%v/s%05d.ts" << L.dir + "/%v/index.m3u8";
	L.cp = new QProcess(L.root);
	HideWindow(L.cp);
	L.cp->setProcessChannelMode(QProcess::MergedChannels);
	QObject::connect(L.cp, &QProcess::readyRead, L.root, []() {
		if (L.cp)
			L.cp->readAll();
	});
	QObject::connect(L.cp, &QProcess::finished, L.root, [](int, QProcess::ExitStatus) {
		L.cp->deleteLater();
		L.cp = nullptr;
		// the graphics chip failed during the service: carry on with the processor
		if (L.receiving && !L.quitting) {
			if (L.enc != "libx264") {
				blog(LOG_WARNING, "[CW Studio] Live: %s stopped making copies, the processor takes over",
				     L.encName.toUtf8().constData());
				L.enc = "libx264";
				L.encName = "the processor";
			}
			QTimer::singleShot(2000, L.root, []() { StartCopies(); });
		}
	});
	L.cp->start(exe, a);
}

/* ---------- a tiny web server: hands the video pieces to the tunnel ---------- */
void Serve(QTcpSocket *s, const QByteArray &req)
{
	const QList<QByteArray> line = req.left(req.indexOf("\r\n")).split(' ');
	const QByteArray method = line.value(0);
	QString path = QString::fromUtf8(line.value(1)).section('?', 0, 0);
	auto reply = [s](int code, const QByteArray &type, const QByteArray &body, const QByteArray &cache) {
		QByteArray h = "HTTP/1.1 " + QByteArray::number(code) + (code == 200 ? " OK" : " Not Found") + "\r\n";
		h += "Content-Type: " + type + "\r\nContent-Length: " + QByteArray::number(body.size()) +
		     "\r\nCache-Control: " + cache + "\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n";
		s->write(h);
		if (s->property("head").toBool() == false)
			s->write(body);
		s->disconnectFromHost();
	};
	s->setProperty("head", method == "HEAD");
	if (method != "GET" && method != "HEAD")
		return reply(404, "text/plain", "no", "no-store");
	if (path == "/status") {
		QJsonObject o{{"receiving", L.receiving}, {"online", Online()}, {"picture", L.picture}, {"worker", L.workerOk}, {"problem", L.lastErr}, {"sending", CWPushStatus().ready}, {"weak", CWPushStatus().weak}, {"stuck", CWPushStatus().stuck}, {"behind", CWPushStatus().behind}, {"sendError", CWPushStatus().err}, {"check", L.check}, {"mbps", CWPushStatus().mbps}, {"copies", L.cp != nullptr}, {"copiesBy", L.encName}};
		return reply(200, "application/json", QJsonDocument(o).toJson(QJsonDocument::Compact), "no-store");
	}
	static const QRegularExpression ok("^/(master\\.m3u8|(orig|480|360)/(index\\.m3u8|s\\d{5}\\.ts))$");
	if (!ok.match(path).hasMatch())
		return reply(404, "text/plain", "no", "no-store");
	QFile f(L.dir + path);
	if (!f.open(QIODevice::ReadOnly))
		return reply(404, "text/plain", "not yet", "no-store");
	const bool list = path.endsWith(".m3u8");
	reply(200, list ? "application/vnd.apple.mpegurl" : "video/mp2t", f.readAll(),
	      list ? "no-cache, max-age=1" : "public, max-age=120");
}
void StartWeb()
{
	if (L.web)
		return;
	L.web = new QTcpServer(L.root);
	QObject::connect(L.web, &QTcpServer::newConnection, L.root, []() {
		while (QTcpSocket *s = L.web->nextPendingConnection()) {
			QObject::connect(s, &QTcpSocket::disconnected, s, &QObject::deleteLater);
			QObject::connect(s, &QTcpSocket::readyRead, s, [s]() {
				QByteArray b = s->property("buf").toByteArray() + s->readAll();
				if (b.size() > 16384) {
					s->abort();
					return;
				}
				if (!b.contains("\r\n\r\n")) {
					s->setProperty("buf", b);
					return;
				}
				Serve(s, b);
			});
		}
	});
	if (!L.web->listen(QHostAddress::LocalHost, WEB_PORT))
		L.lastErr = "The live web server could not start (port " + QString::number(WEB_PORT) + " is busy).";
}

/* ---------- the free Cloudflare tunnel, so phones can reach this computer safely ---------- */
void StartTunnel()
{
	if (L.quitting || L.cf)
		return;
	if (!OwnTunnel())
		return;
	const QString exe = FindTool("cloudflared.exe").isEmpty() ? FindTool("cloudflared") : FindTool("cloudflared.exe");
	if (exe.isEmpty()) {
		L.lastErr = "The tunnel (cloudflared) is missing from CW Studio's folder.";
		return;
	}
	const QString token = Get("TunnelToken").trimmed(), own = Get("TunnelURL").trimmed();
	QStringList a{"tunnel", "--no-autoupdate"};
	if (!token.isEmpty())
		a << "run" << "--token" << token; // the church's own tunnel (a fixed address)
	else
		a << "--url" << QString("http://127.0.0.1:%1").arg(WEB_PORT); // a free quick tunnel (new address each start)
	L.url = token.isEmpty() ? QString() : own;
	L.cf = new QProcess(L.root);
	HideWindow(L.cf);
	L.cf->setProcessChannelMode(QProcess::MergedChannels);
	QObject::connect(L.cf, &QProcess::readyRead, L.root, []() {
		if (!L.cf)
			return;
		const QString out = QString::fromUtf8(L.cf->readAll());
		static const QRegularExpression quick("https://[a-z0-9-]+\\.trycloudflare\\.com");
		auto m = quick.match(out);
		if (m.hasMatch() && L.url != m.captured(0)) {
			L.url = m.captured(0);
			blog(LOG_INFO, "[CW Studio] Live: tunnel ready at %s", L.url.toUtf8().constData());
			Tell(true);
		}
	});
	QObject::connect(L.cf, &QProcess::finished, L.root, [](int, QProcess::ExitStatus) {
		L.cf->deleteLater();
		L.cf = nullptr;
		L.url.clear();
		Tell(true);
		if (!L.quitting)
			QTimer::singleShot(5000, L.root, []() { StartTunnel(); });
	});
	L.cf->start(exe, a);
}

void StopAll()
{
	L.quitting = true;
	CWPushStop();
	for (QProcess *p : {L.ff, L.cf, L.cp})
		if (p) {
			p->disconnect();
			p->kill();
			p->waitForFinished(2000);
			p->deleteLater();
		}
	L.ff = L.cf = L.cp = nullptr;
	if (L.web) {
		L.web->close();
		L.web->deleteLater();
		L.web = nullptr;
	}
	L.receiving = false;
	L.url.clear();
}

void StartForRole()
{
	StopAll();
	L.quitting = false;
	L.lastErr.clear();
	const QString r = Role();
	if (r == "here" || r == "serve") {
		StartWeb();
		StartReceiver();
		StartTunnel();
	}
}

/* point CW Studio's "Start Streaming" at the receiver (here, or on the other computer) */
void PointStreaming()
{
	if (obs_frontend_streaming_active())
		return;
	const QString r = Role();
	QString server;
	if (r == "here")
		server = QString("rtmp://127.0.0.1:%1/live").arg(Port());
	else if (r == "send" && !Get("ServerIP").trimmed().isEmpty())
		server = QString("rtmp://%1:%2/live").arg(Get("ServerIP").trimmed()).arg(Port());
	if (server.isEmpty())
		return;
	OBSDataAutoRelease s = obs_data_create();
	obs_data_set_string(s, "server", server.toUtf8().constData());
	obs_data_set_string(s, "key", "cw");
	obs_service_t *svc = obs_service_create("rtmp_custom", "default_service", s, nullptr);
	if (!svc)
		return;
	obs_frontend_set_streaming_service(svc);
	obs_frontend_save_streaming_service();
	obs_service_release(svc);
	blog(LOG_INFO, "[CW Studio] Live: Start Streaming now goes to %s", server.toUtf8().constData());
}

QString ThisComputerAddress()
{
	for (const QHostAddress &a : QNetworkInterface::allAddresses())
		if (a.protocol() == QAbstractSocket::IPv4Protocol && !a.isLoopback() &&
		    !a.toString().startsWith("169.254"))
			return a.toString();
	return "unknown";
}

QString StatusText()
{
	const QString r = Role();
	if (r == "off")
		return "Live to CCW Studios is off.";
	if (r == "send")
		return "This computer sends its stream to the live server at " + Get("ServerIP", "(not set)") +
		       ". Press Start Streaming as usual.";
	QStringList t;
	t << (L.receiving ? "🔴 Receiving the stream" + (L.picture.isEmpty() ? QString() : " (" + L.picture + ")")
			  : (L.ff ? "Ready. Press Start Streaming to go live." : "Starting the receiver…"));
	obs_video_info ovi = {};
	if (obs_get_video_info(&ovi) && ovi.output_height < ovi.base_height && ovi.output_height < 1080)
		t << QString("⚠️ The picture is made smaller before it is sent and recorded: %1x%2 becomes %3x%4. For full quality choose %1x%2 in Settings > Video > Output (Scaled) Resolution.")
			     .arg(ovi.base_width).arg(ovi.base_height).arg(ovi.output_width).arg(ovi.output_height);
	if (ovi.base_height > 0 && ovi.base_height < 1080)
		t << QString("⚠️ The canvas is only %1x%2, so the picture is less sharp. Choose 1920x1080 in Settings > Video > Base (Canvas) Resolution.")
			     .arg(ovi.base_width).arg(ovi.base_height);
	const CWPushInfo up = CWPushStatus();
	if (OwnTunnel())
		t << (L.url.isEmpty() ? "Tunnel: connecting…" : "Tunnel: " + L.url);
	else if (!L.receiving)
		t << (L.checking ? "Checking that video can leave this computer…" : L.check);
	else if (up.stuck)
		t << "⚠️ The video is not getting out" + (up.err.isEmpty() ? QString() : ": " + up.err) + ". Trying again…";
	else if (!up.ready)
		t << "Sending the first pieces of the video…";
	else if (up.weak)
		t << "⚠️ This internet is slow, so members get the smaller picture for now. The original comes back by itself.";
	else
		t << "✅ Sending the video" + (up.mbps > 0 ? QString(" (upload speed about %1 Mbps)").arg(up.mbps, 0, 'f', 1) : QString()) + ".";
	if (L.receiving)
		t << (L.cp ? "Smaller copies (480p, 360p) made by " + (L.encName.isEmpty() ? QString("the processor") : L.encName) + "."
			   : "Starting the smaller copies…");
	if (Get("Worker").isEmpty() || Get("Key").isEmpty())
		t << "⚠️ Add the CCW Studios server address and live key so the app knows when you are live.";
	else
		t << (Online() && !L.url.isEmpty() && L.workerOk && L.told ? "✅ The CCW Studios app shows the service as live."
								  : (L.workerOk ? "✅ Linked to the CCW Studios server. " : QString()) + "The app will show it as live once the stream arrives.");
	if (!L.lastErr.isEmpty())
		t << "⚠️ " + L.lastErr;
	return t.join("\n");
}

// sends a small file to the server, so the media team knows before the service that this internet can carry the live
void Check()
{
	const QString worker = Get("Worker").trimmed(), key = Get("Key").trimmed(), role = Role();
	if (L.checking || L.receiving || OwnTunnel() || worker.isEmpty() || key.isEmpty() || (role != "here" && role != "serve"))
		return;
	L.checking = true;
	CWPushTest(worker, key, [](bool ok, QString err, double mbps) {
		L.checking = false;
		if (!L.root)
			return;
		const QString speed = QString::number(mbps, 'f', 1);
		if (!ok)
			L.check = "⚠️ Video cannot leave this computer: " + err + ". Try another internet, then press Save.";
		else if (mbps < 1.5)
			L.check = "⚠️ Video can leave this computer, but the upload is very slow (" + speed + " Mbps). The live may stop and start.";
		else if (mbps < 5)
			L.check = "✅ Video can leave this computer (upload about " + speed + " Mbps). Members may get the smaller picture at times.";
		else
			L.check = "✅ Video can leave this computer (upload about " + speed + " Mbps).";
		blog(LOG_INFO, "[CW Studio] Live check: %s", L.check.toUtf8().constData());
	});
}

void OpenDialog()
{
	QWidget *main = static_cast<QWidget *>(obs_frontend_get_main_window());
	QDialog d(main);
	d.setWindowTitle("CCW Studios Live");
	d.setMinimumWidth(520);
	auto *v = new QVBoxLayout(&d);
	auto *intro = new QLabel("Send the service straight to the CCW Studios app, in the quality CW Studio streams, "
				 "plus smaller copies for weak phone data. No outside video service is needed.");
	intro->setWordWrap(true);
	v->addWidget(intro);
	auto *f = new QFormLayout();
	auto *role = new QComboBox();
	role->addItem("This computer runs the service and the live server", "here");
	role->addItem("This computer is the live server for another computer", "serve");
	role->addItem("This computer sends its stream to the live server on another computer", "send");
	role->addItem("Off", "off");
	role->setCurrentIndex(qMax(0, role->findData(Role())));
	f->addRow("This computer", role);
	auto *ip = new QLineEdit(Get("ServerIP"));
	ip->setPlaceholderText("the live server computer's address, e.g. 192.168.1.20");
	f->addRow("Live server address", ip);
	auto *mine = new QLabel("This computer's address: <b>" + ThisComputerAddress() + "</b> (type it on the other computer)");
	f->addRow("", mine);
	auto *worker = new QLineEdit(Get("Worker"));
	worker->setPlaceholderText("https://…workers.dev");
	f->addRow("CCW Studios server", worker);
	auto *key = new QLineEdit(Get("Key"));
	key->setEchoMode(QLineEdit::Password);
	key->setPlaceholderText("the live key set in Cloudflare");
	f->addRow("Live key", key);
	auto *tok = new QLineEdit(Get("TunnelToken"));
	tok->setEchoMode(QLineEdit::Password);
	tok->setPlaceholderText("optional: the church's own Cloudflare tunnel token");
	const bool tunnel = !Get("TunnelToken").isEmpty(); // only for a church that already set one up
	if (tunnel)
		f->addRow("Own tunnel (optional)", tok);
	auto *own = new QLineEdit(Get("TunnelURL"));
	own->setPlaceholderText("optional: that tunnel's address, e.g. https://live.example.org");
	if (tunnel)
		f->addRow("Own tunnel address", own);
	else
		for (QLineEdit *e : {tok, own}) {
			e->setParent(&d);
			e->hide();
		}
	auto *online = new QCheckBox("Online Scripture listening: more accurate, uses the internet (offline backup stays ready)");
	online->setChecked(Get("Online", "1") != "0");
	f->addRow("Listening", online);
	auto *sendRec = new QCheckBox("After each recording, offer to send it to CCW Host as a draft");
	sendRec->setChecked(Get("SendRec", "1") != "0");
	f->addRow("Recordings", sendRec);
	auto *recQ = new QComboBox();
	recQ->addItem("720p copy (saves space and members' data)", "720");
	recQ->addItem("Original quality", "orig");
	recQ->setCurrentIndex(qMax(0, recQ->findData(Get("RecQ", "720"))));
	f->addRow("Recording sent as", recQ);
	v->addLayout(f);
	auto *status = new QLabel(StatusText());
	status->setWordWrap(true);
	status->setTextInteractionFlags(Qt::TextSelectableByMouse);
	status->setStyleSheet("padding:8px;border:1px solid #555;border-radius:6px");
	v->addWidget(status);
	auto *bb = new QDialogButtonBox(QDialogButtonBox::Save | QDialogButtonBox::Close);
	v->addWidget(bb);
	auto showFields = [=]() {
		const QString r = role->currentData().toString();
		ip->setEnabled(r == "send");
		mine->setVisible(r == "serve");
		worker->setEnabled(r != "send" && r != "off");
		key->setEnabled(r != "send" && r != "off");
		tok->setEnabled(r != "send" && r != "off");
		own->setEnabled(r != "send" && r != "off");
	};
	showFields();
	QObject::connect(role, &QComboBox::currentIndexChanged, &d, showFields);
	QTimer tick;
	QObject::connect(&tick, &QTimer::timeout, &d, [=]() { status->setText(StatusText()); });
	tick.start(1000);
	QObject::connect(bb, &QDialogButtonBox::rejected, &d, &QDialog::reject);
	QObject::connect(bb, &QDialogButtonBox::accepted, &d, [&]() {
		Set("Role", role->currentData().toString());
		Set("ServerIP", ip->text().trimmed());
		Set("Worker", worker->text().trimmed().remove(QRegularExpression("/+$")));
		Set("Key", key->text().trimmed());
		Set("TunnelToken", tok->text().trimmed());
		Set("TunnelURL", own->text().trimmed().remove(QRegularExpression("/+$")));
		Set("Online", online->isChecked() ? "1" : "0");
		Set("SendRec", sendRec->isChecked() ? "1" : "0");
		Set("RecQ", recQ->currentData().toString());
		PointStreaming();
		StartForRole();
		L.workerOk = false;
		QTimer::singleShot(500, L.root, []() { Tell(true); });
		L.check.clear();
		Check();
		status->setText(StatusText());
	});
	Check();
	d.exec();
}

void FrontendEvent(enum obs_frontend_event e, void *)
{
	if (e == OBS_FRONTEND_EVENT_EXIT)
		CWLiveShutdown();
	else if (e == OBS_FRONTEND_EVENT_STREAMING_STOPPED) {
		// this computer's own stream stopped: make sure the receiver ends it too
		QTimer::singleShot(3000, L.root, []() {
			if (Role() == "here" && L.ff && L.receiving)
				L.ff->kill();
		});
		QTimer::singleShot(4000, L.root, []() { Tell(true); });
	}
}

} // namespace

void CWLiveInit()
{
	L.root = new QObject();
	L.net = new QNetworkAccessManager(L.root);
	L.dir = CWWorkDir() + "/cw-live";
	L.beat = new QTimer(L.root);
	QObject::connect(L.beat, &QTimer::timeout, L.root, []() { Tell(); });
	L.beat->start(20000);
	auto *mw = new QTimer(L.root);
	QObject::connect(mw, &QTimer::timeout, L.root, []() {
		WriteMaster();
		Tell();
		// no new video for 20 seconds: the stream has ended (even if the receiver did not notice)
		if (L.receiving && L.ff) {
			const QFileInfo fi(L.dir + "/orig/index.m3u8");
			const QDateTime last = fi.exists() ? fi.lastModified() : QDateTime();
			if (last.isValid() && last.secsTo(QDateTime::currentDateTime()) > 20) {
				blog(LOG_INFO, "[CW Studio] Live: no new video for 20 seconds, the stream has ended");
				L.ff->kill();
			}
		}
	});
	mw->start(2000);
	FindEncoder();
	QAction *act = static_cast<QAction *>(obs_frontend_add_tools_menu_qaction("CCW Studios Live…"));
	QObject::connect(act, &QAction::triggered, L.root, []() { OpenDialog(); });
	obs_frontend_add_event_callback(FrontendEvent, nullptr);
	// first time: Start Streaming goes to this computer's own live server
	if (Get("Pointed").isEmpty()) {
		PointStreaming();
		Set("Pointed", "1");
	}
	StartForRole();
	QTimer::singleShot(4000, L.root, []() { // checks the link to the server, and that video can leave this computer
		Tell(true);
		Check();
	});
	blog(LOG_INFO, "[CW Studio] Live to CCW Studios: %s", Role().toUtf8().constData());
}

void CWLiveShutdown()
{
	if (!L.root)
		return;
	L.receiving = false;
	Tell(true); // tell the app the service has ended
	StopAll();
	delete L.root;
	L.root = nullptr;
}
