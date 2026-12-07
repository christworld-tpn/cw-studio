#pragma once

// CW Studio: every scene shown as a small live picture under Preview and Live.
// Click = get it ready (Preview), double-click = put it straight on air.

#include <QFrame>
#include <QPointer>
#include <obs.hpp>
#include <obs-frontend-api.h>
#include <vector>

class OBSQTDisplay;
class QLabel;
class QPushButton;

class CWSceneTile : public QFrame {
	Q_OBJECT

public:
	CWSceneTile(obs_source_t *scene, int number, QWidget *parent);
	~CWSceneTile();

	OBSWeakSource weak;
	QString name;
	OBSQTDisplay *display = nullptr;
	QLabel *label = nullptr;
	int number = 0;

	void SetState(bool live, bool ready);
	static void Draw(void *data, uint32_t cx, uint32_t cy);

signals:
	void Clicked(CWSceneTile *tile);
	void DoubleClicked(CWSceneTile *tile);
	void MenuRequested(CWSceneTile *tile);

protected:
	bool eventFilter(QObject *obj, QEvent *event) override;

private:
	bool showing = false;
	bool live = false, ready = false;
	void UpdateLabel();
};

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
	QLabel *title = nullptr;
	QWidget *area = nullptr;
	QPushButton *addButton = nullptr;
	std::vector<CWSceneTile *> tiles;

	void Relayout();
	void OnClicked(CWSceneTile *tile);
	void OnDoubleClicked(CWSceneTile *tile);
	void OnMenu(CWSceneTile *tile);
	static void FrontendEvent(enum obs_frontend_event event, void *data);
};
