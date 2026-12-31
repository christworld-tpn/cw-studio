#include "CWPush.hpp"
#include <obs.h>
#include <curl/curl.h>
#include <QCoreApplication>
#include <QDateTime>
#include <QFile>
#include <QFileInfo>
#include <QJsonDocument>
#include <QJsonObject>
#include <QRandomGenerator>
#include <QStringList>
#include <QVector>
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <memory>
#include <mutex>
#include <string>
#include <thread>

QString CWOtherBase(const QString &worker)
{
	return worker.contains("thepriestnation-inc.workers.dev") ? QString("https://tv.thepriestnation.org") : QString();
}

namespace {

qint64 Now() { return QDateTime::currentMSecsSinceEpoch(); }

struct Piece { // one line of a list viewers read
	QString uri;
	double dur = 4;
	bool gap = false; // something was left out just before it
	qint64 wall = 0;  // when it was finished on this computer
};
struct Local { // a piece on this computer
	int n = 0;
	double dur = 4;
	qint64 wall = 0;
	QString file;
};

struct Session {
	QString dir, id;
	QStringList bases;
	QByteArray key;
	std::atomic<bool> stop{false};
	std::atomic<int> base{0};
	std::mutex m; // guards everything below
	QVector<Piece> smallPieces; // the 480p pieces that have arrived (shown in place of the original on weak internet)
	bool have480 = false, have360 = false, haveOrig = false;
	CWPushInfo info;
	qint64 lastOk = 0;
	std::thread t[3];
};
std::shared_ptr<Session> S;

/* ---------- one upload ---------- */
struct Up {
	const char *p;
	size_t left;
	const char *from;
	size_t size;
	const std::atomic<bool> *stop;
	qint64 until;
};
size_t Give(char *to, size_t s, size_t n, void *u)
{
	auto *x = static_cast<Up *>(u);
	const size_t k = std::min(s * n, x->left);
	memcpy(to, x->p, k);
	x->p += k;
	x->left -= k;
	return k;
}
int Back(void *u, curl_off_t at, int) // the library asks to start over (a connection the server had closed)
{
	auto *x = static_cast<Up *>(u);
	if (at < 0 || (size_t)at > x->size)
		return CURL_SEEKFUNC_FAIL;
	x->p = x->from + at;
	x->left = x->size - (size_t)at;
	return CURL_SEEKFUNC_OK;
}
size_t Take(char *p, size_t s, size_t n, void *u)
{
	auto *b = static_cast<std::string *>(u);
	if (b->size() < 4000)
		b->append(p, s * n);
	return s * n;
}
int Watch(void *u, curl_off_t, curl_off_t, curl_off_t, curl_off_t)
{
	auto *x = static_cast<Up *>(u);
	return (x->stop && *x->stop) || Now() > x->until ? 1 : 0;
}

struct Sender { // keeps its connection open between pieces
	CURL *c = nullptr;
	~Sender() { Close(); }
	void Close()
	{
		if (c)
			curl_easy_cleanup(c);
		c = nullptr;
	}
	// 0 = arrived, otherwise the reason; http = the server's answer (0 when it could not be reached)
	QString Put(const QString &url, const QByteArray &key, const QByteArray &body, const QByteArray &list, int seconds,
		    const std::atomic<bool> *stop, long &http, double &mbps)
	{
		http = 0;
		if (!c)
			c = curl_easy_init();
		if (!c)
			return "could not start";
		curl_easy_reset(c); // settings only: the open connection is kept
		Up u{body.constData(), (size_t)body.size(), body.constData(), (size_t)body.size(), stop, Now() + seconds * 1000LL};
		std::string resp;
		curl_slist *h = curl_slist_append(nullptr, ("X-CW-Key: " + key).constData());
		h = curl_slist_append(h, "Expect:");
		h = curl_slist_append(h, "Content-Type: application/octet-stream");
		if (!list.isEmpty())
			h = curl_slist_append(h, ("X-CW-List: " + list.toBase64()).constData());
		const QByteArray at = url.toUtf8();
		curl_easy_setopt(c, CURLOPT_URL, at.constData());
		curl_easy_setopt(c, CURLOPT_HTTPHEADER, h);
		curl_easy_setopt(c, CURLOPT_UPLOAD, 1L);
		curl_easy_setopt(c, CURLOPT_INFILESIZE_LARGE, (curl_off_t)body.size());
		curl_easy_setopt(c, CURLOPT_READFUNCTION, Give);
		curl_easy_setopt(c, CURLOPT_READDATA, &u);
		curl_easy_setopt(c, CURLOPT_SEEKFUNCTION, Back);
		curl_easy_setopt(c, CURLOPT_SEEKDATA, &u);
		curl_easy_setopt(c, CURLOPT_HTTP_VERSION, (long)CURL_HTTP_VERSION_1_1);
		curl_easy_setopt(c, CURLOPT_WRITEFUNCTION, Take);
		curl_easy_setopt(c, CURLOPT_WRITEDATA, &resp);
		curl_easy_setopt(c, CURLOPT_NOPROGRESS, 0L);
		curl_easy_setopt(c, CURLOPT_XFERINFOFUNCTION, Watch);
		curl_easy_setopt(c, CURLOPT_XFERINFODATA, &u);
		curl_easy_setopt(c, CURLOPT_CONNECTTIMEOUT, 8L);
		curl_easy_setopt(c, CURLOPT_TIMEOUT, (long)seconds + 2);
		curl_easy_setopt(c, CURLOPT_NOSIGNAL, 1L);
		curl_easy_setopt(c, CURLOPT_TCP_KEEPALIVE, 1L);
		curl_easy_setopt(c, CURLOPT_UPLOAD_BUFFERSIZE, 256L * 1024);
#ifdef CURLSSLOPT_REVOKE_BEST_EFFORT
		curl_easy_setopt(c, CURLOPT_SSL_OPTIONS, (long)CURLSSLOPT_REVOKE_BEST_EFFORT);
#endif
		const qint64 t0 = Now();
		const CURLcode r = curl_easy_perform(c);
		curl_easy_getinfo(c, CURLINFO_RESPONSE_CODE, &http);
		curl_slist_free_all(h);
		if (r != CURLE_OK) {
			http = 0;
			Close(); // a fresh connection next time
			return r == CURLE_ABORTED_BY_CALLBACK ? QString("the internet is too slow") : QString::fromUtf8(curl_easy_strerror(r));
		}
		if (http < 200 || http > 299) {
			const QString e = QJsonDocument::fromJson(QByteArray::fromStdString(resp)).object().value("error").toString();
			return e == "wrong live key" ? QString("The live key is not the same as the one in Cloudflare. Type it again.")
						     : e.isEmpty() ? QString("the server answered %1").arg(http) : e;
		}
		mbps = body.size() * 8.0 / 1000.0 / std::max<qint64>(1, Now() - t0);
		return QString();
	}
};

/* ---------- what is waiting on this computer ---------- */
QVector<Local> ReadLocal(const QString &folder)
{
	QVector<Local> out;
	QFile f(folder + "/index.m3u8");
	if (!f.open(QIODevice::ReadOnly))
		return out;
	double dur = 4;
	for (const QByteArray &raw : f.readAll().split('\n')) {
		const QByteArray l = raw.trimmed();
		if (l.startsWith("#EXTINF:"))
			dur = l.mid(8).split(',').value(0).toDouble();
		else if (l.endsWith(".ts")) {
			const QString name = QString::fromUtf8(l).section('/', -1);
			Local p;
			p.n = name.mid(1, 5).toInt();
			p.dur = dur > 0 ? dur : 4;
			p.file = folder + "/" + name;
			const QFileInfo i(p.file);
			if (!i.exists())
				continue;
			p.wall = i.lastModified().toMSecsSinceEpoch();
			out << p;
		}
	}
	return out;
}

void Nap(const Session &s, int ms)
{
	for (int i = 0; i < ms && !s.stop; i += 50)
		std::this_thread::sleep_for(std::chrono::milliseconds(50));
}

/* ---------- one quality: 0 the original, 1 480p, 2 360p ---------- */
void Run(std::shared_ptr<Session> s, int q)
{
	static const char *NAMES[] = {"orig", "480", "360"};
	const QString name = NAMES[q], folder = s->dir + "/" + name;
	Sender net;
	QVector<Piece> shown; // the last lines of the list
	int total = 0, gapsGone = 0, sent = 0, lastN = -1, target = 5, fails = 0, smallAt = 0;
	qint64 lastWall = 0, weakUntil = 0, startedAt = Now();
	int weakFor = 45;
	bool gap = false, weak = false;
	QByteArray master;

	auto add = [&](const Piece &p) {
		shown << p;
		total++;
		target = std::max(target, (int)std::ceil(p.dur));
		while (shown.size() > 8) {
			if (shown.first().gap)
				gapsGone++;
			shown.removeFirst();
		}
	};
	auto list = [&]() {
		QByteArray o = "#EXTM3U\n#EXT-X-VERSION:6\n#EXT-X-TARGETDURATION:" + QByteArray::number(target) +
			       "\n#EXT-X-MEDIA-SEQUENCE:" + QByteArray::number(total - (int)shown.size()) +
			       "\n#EXT-X-DISCONTINUITY-SEQUENCE:" + QByteArray::number(gapsGone) + "\n#EXT-X-INDEPENDENT-SEGMENTS\n";
		for (const Piece &p : shown)
			o += (p.gap ? QByteArray("#EXT-X-DISCONTINUITY\n") : QByteArray()) + "#EXTINF:" + QByteArray::number(p.dur, 'f', 3) +
			     ",\n" + p.uri.toUtf8() + "\n";
		return o;
	};
	// tries once; on a network fault the next try uses the other address
	auto put = [&](const QString &what, const QByteArray &body, const QByteArray &lst, int seconds, qint64 wall) {
		long http = 0;
		double mbps = 0;
		const int b = s->base;
		const QString e = net.Put(s->bases.value(b) + "/tv/hls/put/" + s->id + "/" + what, s->key, body, lst, seconds, &s->stop, http, mbps);
		std::lock_guard<std::mutex> g(s->m);
		if (e.isEmpty()) {
			fails = 0;
			s->lastOk = Now();
			s->info.err.clear();
			if (body.size() > 100000)
				s->info.mbps = s->info.mbps > 0 ? s->info.mbps * 0.6 + mbps * 0.4 : mbps;
			if (q == 0 && wall)
				s->info.behind = (int)((Now() - wall) / 1000);
			return true;
		}
		if (s->stop)
			return false;
		fails++;
		s->info.err = e;
		if (!http && s->bases.size() > 1 && fails % 2 == 0)
			s->base = (b + 1) % (int)s->bases.size();
		return false;
	};

	while (!s->stop) {
		if (q == 0) { // the list of qualities: wait a little for the smaller copies, so the first viewers get them too
			QFile f(s->dir + "/master.m3u8");
			if (total > 0 && f.open(QIODevice::ReadOnly)) {
				const QByteArray now = f.readAll();
				bool copies;
				{
					std::lock_guard<std::mutex> g(s->m);
					copies = s->have480 && s->have360;
				}
				const bool names = now.contains("480/index.m3u8");
				if (now != master && !now.isEmpty() && ((names && copies) || (!names && Now() - startedAt > 15000 && master.isEmpty())) &&
				    put("master.m3u8", now, {}, 10, 0)) {
					master = now;
					std::lock_guard<std::mutex> g(s->m);
					if (!s->info.ready)
						blog(LOG_INFO, "[CW Studio] Live: viewers can watch (%s)", names ? "all qualities" : "original only");
					s->info.ready = true;
				}
			}
		}

		if (weak) { // the internet cannot carry the original: its viewers get the 480p pieces until it recovers
			QVector<Piece> fresh;
			{
				std::lock_guard<std::mutex> g(s->m);
				for (; smallAt < s->smallPieces.size(); smallAt++)
					if (s->smallPieces[smallAt].wall > lastWall + s->smallPieces[smallAt].dur * 500)
						fresh << s->smallPieces[smallAt];
			}
			for (Piece p : fresh) {
				p.uri = "../480/" + p.uri;
				p.gap = p.gap || gap;
				gap = false;
				lastWall = p.wall;
				add(p);
			}
			if (!fresh.isEmpty())
				while (!s->stop && !put("orig/index.m3u8", list(), {}, 8, lastWall))
					Nap(*s, 500);
			if (Now() > weakUntil) {
				weak = false;
				gap = true;
				lastN = -2; // pick up again from the newest original piece
				startedAt = 0;
				std::lock_guard<std::mutex> g(s->m);
				s->info.weak = false;
			} else
				Nap(*s, 250);
			continue;
		}

		QVector<Local> here = ReadLocal(folder);
		if (!here.isEmpty() && here.last().n < lastN) { // the maker started again from zero
			lastN = -1;
			gap = true;
		}
		if (lastN == -2) {
			while (here.size() > 1 && here.first().wall <= lastWall + here.first().dur * 500)
				here.removeFirst();
		} else
			while (!here.isEmpty() && here.first().n <= lastN)
				here.removeFirst();
		if (here.isEmpty() || (lastN == -2 && here.first().wall <= lastWall + here.first().dur * 500)) {
			Nap(*s, 200);
			continue;
		}
		bool canSwap = false;
		if (q == 0) {
			std::lock_guard<std::mutex> g(s->m);
			canSwap = !s->smallPieces.isEmpty() && Now() - s->smallPieces.last().wall < 25000;
		}
		const bool late = here.size() >= (q == 0 ? 3 : 6);
		if (late && canSwap) {
			weak = true;
			gap = true;
			weakUntil = Now() + weakFor * 1000LL;
			weakFor = std::min(weakFor * 2, 300);
			{
				std::lock_guard<std::mutex> g(s->m);
				smallAt = std::max(0, (int)s->smallPieces.size() - 8);
				s->info.weak = true;
			}
			blog(LOG_INFO, "[CW Studio] Live: the internet is slow, sending the smaller copy for now");
			net.Close();
			continue;
		}
		if (late) { // too far behind: jump to the newest, a live must stay live
			while (here.size() > 2)
				here.removeFirst();
			gap = true;
		}
		const Local &p = here.first();
		QFile f(p.file);
		if (!f.open(QIODevice::ReadOnly)) {
			lastN = p.n;
			gap = true;
			continue;
		}
		const QByteArray body = f.readAll();
		f.close();
		// the list with this piece added
		const auto keepShown = shown;
		const int keepTotal = total, keepGaps = gapsGone;
		Piece line;
		line.uri = QString("s%1.ts").arg(sent, 5, 10, QChar('0'));
		line.dur = p.dur;
		line.gap = gap && total > 0;
		line.wall = p.wall;
		add(line);
		if (put(name + "/" + line.uri, body, list(), canSwap ? 12 : 25, p.wall)) {
			sent++;
			lastN = p.n;
			lastWall = p.wall;
			gap = false;
			if (q == 0 && weakFor > 45 && Now() - weakUntil > 180000)
				weakFor = 45;
			std::lock_guard<std::mutex> g(s->m);
			if (q == 1) {
				s->have480 = true;
				s->smallPieces << line;
			} else if (q == 2)
				s->have360 = true;
			else
				s->haveOrig = true;
		} else { // not sent: the list goes back to how it was, and the piece is tried again
			shown = keepShown;
			total = keepTotal;
			gapsGone = keepGaps;
			Nap(*s, std::min(2000, 300 * fails));
		}
	}
}

} // namespace

void CWPushStart(const QString &dir, const QString &worker, const QString &key)
{
	CWPushStop();
	if (worker.isEmpty() || key.isEmpty())
		return;
	auto s = std::make_shared<Session>();
	s->dir = dir;
	s->key = key.toUtf8();
	s->bases << worker;
	if (!CWOtherBase(worker).isEmpty())
		s->bases << CWOtherBase(worker);
	static const char *AB = "abcdefghijklmnopqrstuvwxyz0123456789";
	for (int i = 0; i < 16; i++)
		s->id += AB[QRandomGenerator::system()->bounded(36)];
	s->info.id = s->id;
	s->lastOk = Now();
	S = s;
	for (int q = 0; q < 3; q++)
		s->t[q] = std::thread(Run, s, q);
}

void CWPushStop()
{
	auto s = S;
	S.reset();
	if (!s)
		return;
	s->stop = true;
	for (std::thread &t : s->t)
		if (t.joinable())
			t.join();
}

CWPushInfo CWPushStatus()
{
	auto s = S;
	if (!s)
		return {};
	std::lock_guard<std::mutex> g(s->m);
	CWPushInfo i = s->info;
	i.stuck = Now() - s->lastOk > 12000;
	return i;
}

void CWPushTest(const QString &worker, const QString &key, std::function<void(bool, QString, double)> done)
{
	QStringList bases{worker};
	if (!CWOtherBase(worker).isEmpty())
		bases << CWOtherBase(worker);
	const QByteArray k = key.toUtf8();
	std::thread([bases, k, done]() {
		QString err;
		double mbps = 0;
		bool ok = false;
		for (const QString &b : bases) {
			Sender net;
			long http = 0;
			double warm = 0;
			err = net.Put(b + "/tv/hls/put/test", k, QByteArray(2000, 'x'), {}, 12, nullptr, http, warm); // opens the connection
			if (err.isEmpty())
				err = net.Put(b + "/tv/hls/put/test", k, QByteArray(1500000, 'x'), {}, 25, nullptr, http, mbps);
			ok = err.isEmpty();
			if (ok || http)
				break; // it arrived, or the server gave a clear answer
		}
		QMetaObject::invokeMethod(qApp, [=]() { done(ok, err, mbps); }, Qt::QueuedConnection);
	}).detach();
}
