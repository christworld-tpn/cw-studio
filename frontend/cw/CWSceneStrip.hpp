#pragma once

// CW Studio: live pictures of every scene (left column) and of every camera in the scene (under Preview).
// Click = get it ready in Preview, double-click = put it straight on air.
// The camera row also holds Self mode: the camera of whoever is speaking goes live by itself.

#include <QFrame>
#include <QGuiApplication>
#include <QScreen>
#include <QWidget>
#include <algorithm>
#include <QImage>
#include <QPointer>
#include <QTimer>
#include <obs.hpp>
#include <obs-frontend-api.h>
#include <atomic>
#include <map>
#include <memory>
#include <string>
#include <vector>

class QLabel;
class CWTile;

/* CW Studio: how much smaller CW's own parts (scene pictures, camera pictures) are drawn on a small
   screen. 1.0 on full-HD screens and bigger (nothing changes there); about 0.7 on a 1366x768 laptop. */
inline double CWFitScale(const QWidget *w = nullptr)
{
	QScreen *scr = (w && w->screen()) ? w->screen() : QGuiApplication::primaryScreen();
	if (!scr)
		return 1.0;
	int h = scr->availableGeometry().height();
	if (h >= 1000)
		return 1.0;
	return std::clamp(h / 1040.0, 0.6, 1.0);
}

/* the picture inside a tile: drawn by Qt from a small copy of the source, so there is no separate
   window that can be left behind or show an old picture when the layout moves */
class CWPic : public QWidget {
	Q_OBJECT
public:
	explicit CWPic(CWTile *tile, QWidget *parent);
	CWTile *tile;
protected:
	void paintEvent(QPaintEvent *event) override;
	void resizeEvent(QResizeEvent *event) override;
};
class QPushButton;

/* one live picture of a source (a scene or a camera) */
class CWTile : public QFrame {
	Q_OBJECT

public:
	CWTile(obs_source_t *source, const QString &title, QWidget *parent);
	~CWTile();

	OBSWeakSource weak;
	QString name;
	CWPic *display = nullptr;
	QLabel *label = nullptr;
	QString prefix; // e.g. SCENE · for scenes shown in the camera row

	void SetTitle(const QString &title);
	void SetState(bool live, bool ready);
	QImage Picture();

signals:
	void Clicked(CWTile *tile);
	void DoubleClicked(CWTile *tile);
	void MenuRequested(CWTile *tile);

protected:
	bool eventFilter(QObject *obj, QEvent *event) override;

private:
	QString title;
	bool live = false, ready = false;
	void UpdateLabel();
};

/* lay tiles out to fit the space: as many columns as fit, shrinking the pictures if needed */
void CWLayoutTiles(QWidget *area, const std::vector<QWidget *> &items, int maxW, int minW, int labelH, int gap,
		   bool fitHeight, int &outHeight);

class CWCameraStrip;

/* ---------------- scenes: one column of same-size pictures ---------------- */
class CWSceneStrip : public QFrame {
	Q_OBJECT

public:
	explicit CWSceneStrip(QWidget *parent = nullptr);
	~CWSceneStrip();
	void SetCameraStrip(CWCameraStrip *c) { cameras = c; }
	static void SceneClicked(obs_source_t *scene);
	static void SceneDoubleClicked(obs_source_t *scene);
	static void SceneMenu(QWidget *parent, obs_source_t *scene);

public slots:
	void Rebuild();
	void UpdateStates();

protected:
	void resizeEvent(QResizeEvent *event) override;


private:
	QWidget *area = nullptr;
	QPushButton *addButton = nullptr, *upButton = nullptr, *downButton = nullptr;
	QLabel *moreLabel = nullptr;
	std::vector<CWTile *> tiles;
	QPointer<CWCameraStrip> cameras;
	int offset = 0;

	void Relayout();
	void OnClicked(CWTile *tile);
	void OnDoubleClicked(CWTile *tile);
	void OnMenu(CWTile *tile);
	void Clear();
	static void FrontendEvent(enum obs_frontend_event event, void *data);
};

/* ---------------- cameras in the scene, and Self mode ---------------- */
struct CWMicMeter;

class CWCameraStrip : public QFrame {
	Q_OBJECT

public:
	explicit CWCameraStrip(QWidget *parent = nullptr);
	~CWCameraStrip();

	static bool IsCameraKind(obs_source_t *source);
	static const int SLOTS = 5;
	int FreeSlots() const;
	void SetExtraScenes(const std::vector<obs_source_t *> &scenes);
	void SetSceneStrip(CWSceneStrip *s) { scenesRef = s; }

public slots:
	void Refresh();

protected:
	void resizeEvent(QResizeEvent *event) override;

private:
	QLabel *title = nullptr;
	QPushButton *selfButton = nullptr;
	QPushButton *selfSettings = nullptr;
	QWidget *area = nullptr;
	QLabel *empty = nullptr;
	QPushButton *prevButton = nullptr, *nextButton = nullptr;
	std::vector<CWTile *> tiles;      // cameras from every scene
	std::vector<CWTile *> sceneTiles; // extra scenes using free spaces
	int page = 0;
	int cameraCount = 0;
	QPointer<CWSceneStrip> scenesRef;
	QTimer refreshTimer, selfTimer;
	OBSWeakSource liveCamera; // the camera on air (set whenever a scene goes live)

	// Self mode
	bool selfOn = false;
	std::map<std::string, std::unique_ptr<CWMicMeter>> meters; // microphone name -> level
	std::string selfCandidate;
	double candidateFor = 0.0, quietFor = 0.0, shotFor = 0.0;

	void Relayout();
	OBSSource ActiveScene(); // the scene shown in Preview (or on air, when Preview/Live is off)
	void ShowCamera(obs_source_t *camera, bool goLive);
	void OnClicked(CWTile *tile);
	void OnDoubleClicked(CWTile *tile);
	void OnMenu(CWTile *tile);
	void Clear();
	void RecordLive();
	void SetSelf(bool on);
	void SelfSettings();
	void SelfTick();
	void SyncMeters();
	static void FrontendEvent(enum obs_frontend_event event, void *data);
};
