#pragma once

// CW Studio: live pictures of every scene (left column) and of every camera in the scene (under Preview).
// Click = get it ready in Preview, double-click = put it straight on air.
// The camera row also holds Self mode: the camera of whoever is speaking goes live by itself.

#include <QFrame>
#include <QPointer>
#include <QTimer>
#include <obs.hpp>
#include <obs-frontend-api.h>
#include <atomic>
#include <map>
#include <memory>
#include <string>
#include <vector>

class OBSQTDisplay;
class QLabel;
class QPushButton;

/* one live picture of a source (a scene or a camera) */
class CWTile : public QFrame {
	Q_OBJECT

public:
	CWTile(obs_source_t *source, const QString &title, QWidget *parent);
	~CWTile();

	OBSWeakSource weak;
	QString name;
	OBSQTDisplay *display = nullptr;
	QLabel *label = nullptr;

	void SetTitle(const QString &title);
	void SetState(bool live, bool ready);
	static void Draw(void *data, uint32_t cx, uint32_t cy);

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

/* ---------------- scenes ---------------- */
class CWSceneStrip : public QFrame {
	Q_OBJECT

public:
	explicit CWSceneStrip(QWidget *parent = nullptr);
	~CWSceneStrip();

public slots:
	void Rebuild();
	void UpdateStates();

protected:
	void resizeEvent(QResizeEvent *event) override;

private:
	QWidget *area = nullptr;
	QPushButton *addButton = nullptr;
	std::vector<CWTile *> tiles;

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
	std::vector<CWTile *> tiles;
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
