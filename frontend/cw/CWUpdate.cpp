#include "CWExtras.hpp"

/* CW Studio updates itself.
   Each new CW Studio is published on the church's GitHub page as "CW-Studio-Setup.exe" (see
   .github/workflows/cw-studio-windows.yaml). When CW Studio opens, it checks quietly; if a newer one is out it
   offers "Update now". It never interrupts a live stream or a recording: it waits and asks later. */

#include <obs.hpp>
#include <obs-frontend-api.h>
#include <util/platform.h>
#include <utility/platform.hpp>

#include <QAction>
#include <QDir>
#include <QFile>
#include <QMessageBox>
#include <QMetaObject>
#include <QPointer>
#include <QProcess>
#include <QProgressDialog>
#include <QPushButton>
#include <QTimer>
#include <QWidget>

#include <curl/curl.h>
#include <atomic>
#include <memory>
#include <string>
#include <thread>

QString CWWorkDir(); // in CWLive.cpp

namespace {

QObject *U = nullptr;
const char *RELEASES = "https://api.github.com/repos/christworld-tpn/cw-studio/releases/latest";

QWidget *Main() { return static_cast<QWidget *>(obs_frontend_get_main_window()); }

int LocalBuild()
{
	std::string p;
	if (!GetDataFilePath("cw-version.txt", p))
		return 0;
	QFile f(QString::fromStdString(p));
	if (!f.open(QIODevice::ReadOnly))
		return 0;
	return QString::fromUtf8(f.readAll()).trimmed().section('.', -1).toInt();
}

size_t ToString(char *p, size_t s, size_t n, void *u)
{
	static_cast<std::string *>(u)->append(p, s * n);
	return s * n;
}

bool HttpGet(const std::string &url, std::string &out)
{
	bool ok = false;
	if (CURL *c = curl_easy_init()) {
		curl_slist *h = curl_slist_append(nullptr, "Accept: application/vnd.github+json");
		curl_easy_setopt(c, CURLOPT_URL, url.c_str());
		curl_easy_setopt(c, CURLOPT_HTTPHEADER, h);
		curl_easy_setopt(c, CURLOPT_USERAGENT, "CW-Studio");
		curl_easy_setopt(c, CURLOPT_FOLLOWLOCATION, 1L);
		curl_easy_setopt(c, CURLOPT_TIMEOUT, 20L);
		curl_easy_setopt(c, CURLOPT_NOSIGNAL, 1L);
		curl_easy_setopt(c, CURLOPT_WRITEFUNCTION, ToString);
		curl_easy_setopt(c, CURLOPT_WRITEDATA, &out);
#ifdef _WIN32
		curl_easy_setopt(c, CURLOPT_SSL_OPTIONS, (long)CURLSSLOPT_REVOKE_BEST_EFFORT);
#endif
		long code = 0;
		if (curl_easy_perform(c) == CURLE_OK) {
			curl_easy_getinfo(c, CURLINFO_RESPONSE_CODE, &code);
			ok = code == 200;
		}
		curl_slist_free_all(h);
		curl_easy_cleanup(c);
	}
	return ok;
}

bool Busy() { return obs_frontend_streaming_active() || obs_frontend_recording_active(); }

void Check(bool manual);

struct Download {
	std::atomic<bool> cancel{false};
	FILE *file = nullptr;
	QProgressDialog *box = nullptr;
};

size_t ToFile(char *p, size_t s, size_t n, void *u)
{
	auto *d = static_cast<Download *>(u);
	return d->cancel ? 0 : fwrite(p, s, n, d->file);
}

int Progress(void *u, curl_off_t total, curl_off_t now, curl_off_t, curl_off_t)
{
	auto *d = static_cast<Download *>(u);
	if (d->cancel)
		return 1;
	if (total > 0) {
		const int pct = (int)(now * 100 / total);
		QPointer<QProgressDialog> b = d->box;
		QMetaObject::invokeMethod(U, [b, pct]() { if (b) b->setValue(pct); }, Qt::QueuedConnection);
	}
	return 0;
}

void Install(int build, const QString &url)
{
	auto d = std::make_shared<Download>();
	d->box = new QProgressDialog("Downloading CW Studio 1.0." + QString::number(build) + "…", "Cancel", 0, 100, Main());
	d->box->setWindowTitle("CW Studio update");
	d->box->setWindowModality(Qt::WindowModal);
	d->box->setMinimumDuration(0);
	d->box->setAutoClose(false);
	d->box->setValue(0);
	QObject::connect(d->box, &QProgressDialog::canceled, U, [d]() { d->cancel = true; });
	const QString path = CWWorkDir() + "/CW-Studio-Setup-1.0." + QString::number(build) + ".exe";
	std::thread([d, url, path, build]() {
		bool ok = false;
		d->file = os_fopen(path.toUtf8().constData(), "wb");
		if (d->file) {
			if (CURL *c = curl_easy_init()) {
				curl_easy_setopt(c, CURLOPT_URL, url.toUtf8().constData());
				curl_easy_setopt(c, CURLOPT_USERAGENT, "CW-Studio");
				curl_easy_setopt(c, CURLOPT_FOLLOWLOCATION, 1L);
				curl_easy_setopt(c, CURLOPT_NOSIGNAL, 1L);
				curl_easy_setopt(c, CURLOPT_WRITEFUNCTION, ToFile);
				curl_easy_setopt(c, CURLOPT_WRITEDATA, d.get());
				curl_easy_setopt(c, CURLOPT_NOPROGRESS, 0L);
				curl_easy_setopt(c, CURLOPT_XFERINFOFUNCTION, Progress);
				curl_easy_setopt(c, CURLOPT_XFERINFODATA, d.get());
#ifdef _WIN32
				curl_easy_setopt(c, CURLOPT_SSL_OPTIONS, (long)CURLSSLOPT_REVOKE_BEST_EFFORT);
#endif
				long code = 0;
				if (curl_easy_perform(c) == CURLE_OK) {
					curl_easy_getinfo(c, CURLINFO_RESPONSE_CODE, &code);
					ok = code == 200;
				}
				curl_easy_cleanup(c);
			}
			fclose(d->file);
		}
		const bool cancelled = d->cancel;
		QMetaObject::invokeMethod(
			U,
			[d, ok, cancelled, path, build]() {
				if (d->box)
					d->box->deleteLater();
				if (cancelled) {
					QFile::remove(path);
					return;
				}
				if (!ok) {
					QFile::remove(path);
					QMessageBox::warning(Main(), "CW Studio update",
							     "The update could not be downloaded. Check the internet and try again later "
							     "(Tools > Check for CW Studio updates).");
					return;
				}
				blog(LOG_INFO, "[CW Studio] Installing update 1.0.%d", build);
				// the installer closes CW Studio, puts the new one in place and opens it again
				if (!QProcess::startDetached(path, {"/SILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/CLOSEAPPLICATIONS"})) {
					QMessageBox::warning(Main(), "CW Studio update", "The update could not start. You can run it yourself: " + path);
					return;
				}
				QTimer::singleShot(800, U, []() {
					if (QWidget *w = Main())
						w->close();
				});
			},
			Qt::QueuedConnection);
	}).detach();
}

void Offer(int build, const QString &url)
{
	if (Busy()) { // never during a service: ask again later
		QTimer::singleShot(10 * 60 * 1000, U, []() { Check(false); });
		return;
	}
	QMessageBox box(Main());
	box.setWindowTitle("CW Studio update");
	box.setIcon(QMessageBox::Information);
	box.setText("A new CW Studio is ready (1.0." + QString::number(build) + ").");
	box.setInformativeText("Update now? CW Studio closes, updates itself and opens again in about a minute. "
			       "Your scenes, settings and CW Scripture stay as they are.");
	QPushButton *now = box.addButton("Update now", QMessageBox::AcceptRole);
	box.addButton("Later", QMessageBox::RejectRole);
	box.setDefaultButton(now);
	box.exec();
	if (box.clickedButton() == now)
		Install(build, url);
}

void Check(bool manual)
{
	std::thread([manual]() {
		std::string resp;
		int build = 0;
		QString url;
		const bool ok = HttpGet(RELEASES, resp);
		if (ok) {
			OBSDataAutoRelease d = obs_data_create_from_json(resp.c_str());
			if (d) {
				build = QString::fromUtf8(obs_data_get_string(d, "tag_name")).section('.', -1).toInt();
				OBSDataArrayAutoRelease assets = obs_data_get_array(d, "assets");
				for (size_t i = 0, n = obs_data_array_count(assets); i < n; i++) {
					OBSDataAutoRelease a = obs_data_array_item(assets, i);
					if (QString::fromUtf8(obs_data_get_string(a, "name")) == "CW-Studio-Setup.exe")
						url = QString::fromUtf8(obs_data_get_string(a, "browser_download_url"));
				}
			}
		}
		const int mine = LocalBuild();
		QMetaObject::invokeMethod(
			U,
			[manual, ok, build, url, mine]() {
				if (ok && mine > 0 && build > mine && !url.isEmpty()) {
					Offer(build, url);
				} else if (manual) {
					QMessageBox::information(Main(), "CW Studio update",
								 !ok ? "Could not check for updates. Check the internet and try again."
								     : "CW Studio is up to date (1.0." + QString::number(mine) + ").");
				}
			},
			Qt::QueuedConnection);
	}).detach();
}

} // namespace

void CWUpdateInit()
{
	U = new QObject();
	QAction *act = static_cast<QAction *>(obs_frontend_add_tools_menu_qaction("Check for CW Studio updates"));
	QObject::connect(act, &QAction::triggered, U, []() { Check(true); });
	QTimer::singleShot(20000, U, []() { Check(false); }); // quietly, a little after CW Studio opens
	blog(LOG_INFO, "[CW Studio] Version 1.0.%d", LocalBuild());
}
