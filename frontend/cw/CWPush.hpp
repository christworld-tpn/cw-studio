#pragma once
// CW Studio: sends the live to the CCW Studios server itself, piece by piece, as ordinary secure uploads (port 443, like
// opening any website). Nothing has to reach this computer from outside, so there is no tunnel for a Wi-Fi to block.
#include <QString>
#include <functional>

struct CWPushInfo {
	QString id;           // this live's own name on the server ("r2:<id>" is what the app is told)
	bool ready = false;   // the first pieces and the list have arrived: viewers can watch
	bool weak = false;    // the internet is too slow for the original, viewers of it get the 480p copy
	bool stuck = false;   // nothing has got through for 12 seconds
	double mbps = 0;      // how fast the last pieces went up
	int behind = 0;       // seconds between a piece being ready and arriving
	QString err;
};

void CWPushStart(const QString &dir, const QString &worker, const QString &key);
void CWPushStop();
CWPushInfo CWPushStatus();
// sends a small test file; the answer (ok, message, upload speed in Mbps) arrives on the main thread
void CWPushTest(const QString &worker, const QString &key, std::function<void(bool, QString, double)> done);
// the server's address, and the church's own address for networks that block the first one
QString CWOtherBase(const QString &worker);
