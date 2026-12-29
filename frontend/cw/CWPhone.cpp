#include "CWPhone.hpp"
#include <obs.h>
#include <util/platform.h>
#include <obs-websocket-api.h>
#include <QCoreApplication>
#include <QFile>
#include <QHostAddress>
#include <QNetworkInterface>
#include <QTcpServer>
#include <QTcpSocket>
#include <QTimer>
#include <QJsonDocument>
#include <mutex>
#include <QStringList>

namespace {

constexpr int FIRST_PORT = 4480, PORTS = 6;

struct Phone {
	obs_websocket_vendor vendor = nullptr;
	QObject *root = nullptr;
	QTcpServer *web = nullptr;
	std::mutex m; // guards the three below (the panel's requests arrive on another thread)
	QByteArray key, state = "{}";
	int port = 0;
	qint64 seen = 0;
} P;

QString Address()
{
	QString best;
	int score = -1;
	for (const QNetworkInterface &n : QNetworkInterface::allInterfaces()) {
		if (!(n.flags() & QNetworkInterface::IsUp) || !(n.flags() & QNetworkInterface::IsRunning) ||
		    (n.flags() & QNetworkInterface::IsLoopBack))
			continue;
		const QString name = (n.humanReadableName() + " " + n.name()).toLower();
		const bool made = name.contains("virtual") || name.contains("vethernet") || name.contains("vmware") ||
				  name.contains("bluetooth") || name.contains("docker") || name.contains("vpn");
		for (const QNetworkAddressEntry &e : n.addressEntries()) {
			const QHostAddress a = e.ip();
			if (a.protocol() != QAbstractSocket::IPv4Protocol || a.isLinkLocal())
				continue;
			const QString s = a.toString();
			int v = s.startsWith("192.168.") ? 30 : s.startsWith("10.") ? 20 : s.startsWith("172.") ? 15 : 5;
			if (n.type() == QNetworkInterface::Wifi || n.type() == QNetworkInterface::Ethernet)
				v += 5;
			if (made)
				v -= 20;
			if (v > score) {
				score = v;
				best = s;
			}
		}
	}
	return best;
}

QByteArray Page()
{
	const QString app = QCoreApplication::applicationDirPath();
	for (const char *t : {"/../../data/obs-studio/cw-scripture/phone.html", "/../share/obs/obs-studio/cw-scripture/phone.html"}) {
		QFile f(app + t);
		if (f.open(QIODevice::ReadOnly))
			return f.readAll();
	}
	return {};
}

void Reply(QTcpSocket *s, int code, const QByteArray &type, const QByteArray &body)
{
	QByteArray h = "HTTP/1.1 " + QByteArray::number(code) + (code == 200 ? " OK" : code == 403 ? " Forbidden" : " Not Found");
	h += "\r\nContent-Type: " + type + "\r\nContent-Length: " + QByteArray::number(body.size()) +
	     "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n";
	s->write(h + body);
	s->disconnectFromHost();
}

void Handle(QTcpSocket *s, const QByteArray &head, const QByteArray &body)
{
	const QList<QByteArray> line = head.left(head.indexOf("\r\n")).split(' ');
	const QByteArray method = line.value(0), path = line.value(1).split('?').value(0);
	if (method == "GET" && path == "/") {
		const QByteArray page = Page();
		return page.isEmpty() ? Reply(s, 404, "text/plain", "The phone page is missing.") : Reply(s, 200, "text/html; charset=utf-8", page);
	}
	QByteArray key;
	for (const QByteArray &l : head.split('\n'))
		if (l.toLower().startsWith("x-cw-key:"))
			key = l.mid(9).trimmed();
	QByteArray state;
	{
		std::lock_guard<std::mutex> g(P.m);
		if (P.key.isEmpty() || key != P.key)
			return Reply(s, 403, "text/plain", "key");
		state = P.state;
		P.seen = (qint64)(os_gettime_ns() / 1000000);
	}
	if (method == "GET" && path == "/state")
		return Reply(s, 200, "application/json", state);
	if (method == "POST" && path == "/do") {
		const QJsonDocument d = QJsonDocument::fromJson(body);
		if (!d.isObject())
			return Reply(s, 404, "text/plain", "no");
		obs_data_t *o = obs_data_create();
		obs_data_set_string(o, "json", d.toJson(QJsonDocument::Compact).constData());
		obs_websocket_vendor_emit_event(P.vendor, "phone", o);
		obs_data_release(o);
		return Reply(s, 200, "application/json", "{\"ok\":true}");
	}
	Reply(s, 404, "text/plain", "no");
}

void Start()
{
	if (P.web)
		return;
	P.web = new QTcpServer(P.root);
	QObject::connect(P.web, &QTcpServer::newConnection, P.root, []() {
		while (P.web) {
			QTcpSocket *s = P.web->nextPendingConnection();
			if (!s)
				break;
			QObject::connect(s, &QTcpSocket::disconnected, s, &QObject::deleteLater);
			QTimer::singleShot(15000, s, [s]() { s->abort(); });
			QObject::connect(s, &QTcpSocket::readyRead, s, [s]() {
				if (s->property("done").toBool())
					return;
				const QByteArray b = s->property("buf").toByteArray() + s->readAll();
				const qsizetype e = b.indexOf("\r\n\r\n");
				if (b.size() > 16384)
					return s->abort();
				qsizetype need = 0;
				if (e >= 0)
					for (const QByteArray &l : b.left(e).split('\n'))
						if (l.toLower().startsWith("content-length:"))
							need = l.mid(15).trimmed().toInt();
				if (e < 0 || need < 0 || b.size() < e + 4 + need) {
					s->setProperty("buf", b);
					return;
				}
				s->setProperty("done", true);
				Handle(s, b.left(e + 2), b.mid(e + 4, need));
			});
		}
	});
	for (int i = 0; i < PORTS; i++)
		if (P.web->listen(QHostAddress::AnyIPv4, FIRST_PORT + i))
			break;
	std::lock_guard<std::mutex> g(P.m);
	P.port = P.web->isListening() ? P.web->serverPort() : 0;
	blog(LOG_INFO, "[CW Studio] Phone control: %s on port %d", P.port ? "ready" : "could not start", P.port);
}

void Stop()
{
	if (P.web) {
		P.web->close();
		P.web->deleteLater();
		P.web = nullptr;
	}
	std::lock_guard<std::mutex> g(P.m);
	P.port = 0;
	P.key.clear();
	P.state = "{}";
}

void ReqOn(obs_data_t *req, obs_data_t *res, void *)
{
	const QByteArray key = obs_data_get_string(req, "key");
	if (key.size() < 16 || !P.root) {
		obs_data_set_bool(res, "ok", false);
		return;
	}
	{
		std::lock_guard<std::mutex> g(P.m);
		P.key = key;
	}
	QMetaObject::invokeMethod(P.root, Start, Qt::QueuedConnection);
	obs_data_set_bool(res, "ok", true);
}
void ReqOff(obs_data_t *, obs_data_t *res, void *)
{
	if (P.root)
		QMetaObject::invokeMethod(P.root, Stop, Qt::QueuedConnection);
	obs_data_set_bool(res, "ok", true);
}
void ReqState(obs_data_t *req, obs_data_t *res, void *)
{
	const char *j = obs_data_get_string(req, "json");
	const QString ip = Address();
	std::lock_guard<std::mutex> g(P.m);
	if (j && *j)
		P.state = j;
	obs_data_set_bool(res, "ok", P.port != 0);
	obs_data_set_int(res, "port", P.port);
	obs_data_set_string(res, "ip", ip.toUtf8().constData());
	obs_data_set_bool(res, "phone", P.seen && (qint64)(os_gettime_ns() / 1000000) - P.seen < 5000);
}

} // namespace

void CWPhoneInit(void *vendor)
{
	P.vendor = (obs_websocket_vendor)vendor;
	P.root = new QObject(qApp);
	obs_websocket_vendor_register_request(P.vendor, "phone_on", ReqOn, nullptr);
	obs_websocket_vendor_register_request(P.vendor, "phone_off", ReqOff, nullptr);
	obs_websocket_vendor_register_request(P.vendor, "phone_state", ReqState, nullptr);
}

void CWPhoneShutdown()
{
	Stop();
}
