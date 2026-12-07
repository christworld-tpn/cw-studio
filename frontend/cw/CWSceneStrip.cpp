#include "CWSceneStrip.hpp"

#include <widgets/OBSQTDisplay.hpp>
#include <utility/display-helpers.hpp>

#include <QEvent>
#include <QInputDialog>
#include <QLabel>
#include <QMenu>
#include <QMessageBox>
#include <QMouseEvent>
#include <QPushButton>
#include <QResizeEvent>
#include <QVBoxLayout>

#include <algorithm>
#include <cmath>

/* ---------------- one scene picture ---------------- */

CWSceneTile::CWSceneTile(obs_source_t *scene, int number_, QWidget *parent) : QFrame(parent), number(number_)
{
	weak = OBSGetWeakRef(scene);
	name = QString::fromUtf8(obs_source_get_name(scene));
	setObjectName("cwSceneTile");
	setCursor(Qt::PointingHandCursor);

	auto *lay = new QVBoxLayout(this);
	lay->setContentsMargins(3, 3, 3, 3);
	lay->setSpacing(2);

	display = new OBSQTDisplay(this);
	display->setMinimumSize(80, 45);
	display->setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Expanding);
	lay->addWidget(display, 1);

	label = new QLabel(this);
	label->setFixedHeight(20);
	label->setStyleSheet("QLabel{color:#e8e8ea;font-weight:600;font-size:12px;padding:0 4px;background:transparent;}");
	lay->addWidget(label);

	display->installEventFilter(this);
	label->installEventFilter(this);

	connect(display, &OBSQTDisplay::DisplayCreated, this,
		[this]() { obs_display_add_draw_callback(display->GetDisplay(), CWSceneTile::Draw, this); });

	// keep cameras and videos running while their picture is shown here
	obs_source_inc_showing(scene);
	showing = true;

	SetState(false, false);
}

CWSceneTile::~CWSceneTile()
{
	if (display && display->GetDisplay())
		obs_display_remove_draw_callback(display->GetDisplay(), CWSceneTile::Draw, this);
	if (showing) {
		OBSSourceAutoRelease src = obs_weak_source_get_source(weak);
		if (src)
			obs_source_dec_showing(src);
	}
}

void CWSceneTile::Draw(void *data, uint32_t cx, uint32_t cy)
{
	CWSceneTile *t = static_cast<CWSceneTile *>(data);
	OBSSourceAutoRelease src = obs_weak_source_get_source(t->weak);
	if (!src)
		return;

	uint32_t sw = obs_source_get_base_width(src);
	uint32_t sh = obs_source_get_base_height(src);
	if (!sw || !sh) {
		struct obs_video_info ovi;
		if (!obs_get_video_info(&ovi))
			return;
		sw = ovi.base_width;
		sh = ovi.base_height;
	}

	int x, y;
	float scale;
	GetScaleAndCenterPos((int)sw, (int)sh, (int)cx, (int)cy, x, y, scale);
	int newCX = (int)(scale * (float)sw);
	int newCY = (int)(scale * (float)sh);

	gs_viewport_push();
	gs_projection_push();
	gs_ortho(0.0f, (float)sw, 0.0f, (float)sh, -100.0f, 100.0f);
	gs_set_viewport(x, y, newCX, newCY);
	obs_source_video_render(src);
	gs_projection_pop();
	gs_viewport_pop();
}

void CWSceneTile::SetState(bool live_, bool ready_)
{
	live = live_;
	ready = ready_;
	const char *border = live ? "#e5484d" : ready ? "#2ea043" : "#3a3d45";
	setStyleSheet(QString("QFrame#cwSceneTile{border:3px solid %1;border-radius:6px;background:#000;}"
			      "QFrame#cwSceneTile:hover{border-color:%2;}")
			      .arg(border)
			      .arg(live ? "#e5484d" : ready ? "#2ea043" : "#8a8f99"));
	UpdateLabel();
}

void CWSceneTile::UpdateLabel()
{
	QString tag = live ? "<span style='color:#ff6b6f'>&#9679; LIVE</span>&nbsp; "
			   : ready ? "<span style='color:#5bd17a'>READY</span>&nbsp; "
				   : "";
	label->setText(tag + QString::number(number) + " &middot; " + name.toHtmlEscaped());
	label->setToolTip(name);
}

bool CWSceneTile::eventFilter(QObject *obj, QEvent *event)
{
	if (event->type() == QEvent::MouseButtonDblClick) {
		auto *me = static_cast<QMouseEvent *>(event);
		if (me->button() == Qt::LeftButton) {
			emit DoubleClicked(this);
			return true;
		}
	} else if (event->type() == QEvent::MouseButtonPress) {
		auto *me = static_cast<QMouseEvent *>(event);
		if (me->button() == Qt::LeftButton) {
			emit Clicked(this);
			return true;
		}
		if (me->button() == Qt::RightButton) {
			emit MenuRequested(this);
			return true;
		}
	}
	return QFrame::eventFilter(obj, event);
}

/* ---------------- the strip ---------------- */

CWSceneStrip::CWSceneStrip(QWidget *parent) : QFrame(parent)
{
	setObjectName("cwSceneStrip");
	setStyleSheet("QFrame#cwSceneStrip{background:#202227;border:1px solid #2f3238;border-radius:6px;}");

	title = new QLabel(QStringLiteral("SCENES — click to get ready, double-click to go live"), this);
	title->setStyleSheet("QLabel{color:#c8c8cc;font-size:12px;font-weight:600;background:transparent;}");
	area = new QWidget(this);
	addButton = new QPushButton(QStringLiteral("+"), area);
	addButton->setToolTip(QStringLiteral("Add a scene"));
	addButton->setStyleSheet("QPushButton{font-size:26px;color:#8a8f99;border:2px dashed #3a3d45;border-radius:6px;"
				 "background:transparent;}QPushButton:hover{color:#e0a27a;border-color:#c87a4a;}");
	connect(addButton, &QPushButton::clicked, this, []() {
		QObject *main = static_cast<QObject *>(obs_frontend_get_main_window());
		QMetaObject::invokeMethod(main, "on_actionAddScene_triggered");
	});

	obs_frontend_add_event_callback(CWSceneStrip::FrontendEvent, this);
	QMetaObject::invokeMethod(this, "Rebuild", Qt::QueuedConnection);
}

CWSceneStrip::~CWSceneStrip()
{
	obs_frontend_remove_event_callback(CWSceneStrip::FrontendEvent, this);
	for (CWSceneTile *t : tiles)
		delete t;
	tiles.clear();
}

void CWSceneStrip::FrontendEvent(enum obs_frontend_event event, void *data)
{
	CWSceneStrip *strip = static_cast<CWSceneStrip *>(data);
	switch (event) {
	case OBS_FRONTEND_EVENT_SCENE_LIST_CHANGED:
	case OBS_FRONTEND_EVENT_SCENE_COLLECTION_CHANGED:
	case OBS_FRONTEND_EVENT_FINISHED_LOADING:
		QMetaObject::invokeMethod(strip, "Rebuild", Qt::QueuedConnection);
		break;
	case OBS_FRONTEND_EVENT_SCENE_COLLECTION_CLEANUP:
	case OBS_FRONTEND_EVENT_EXIT:
		for (CWSceneTile *t : strip->tiles)
			delete t;
		strip->tiles.clear();
		break;
	case OBS_FRONTEND_EVENT_SCENE_CHANGED:
	case OBS_FRONTEND_EVENT_PREVIEW_SCENE_CHANGED:
	case OBS_FRONTEND_EVENT_STUDIO_MODE_ENABLED:
	case OBS_FRONTEND_EVENT_STUDIO_MODE_DISABLED:
		QMetaObject::invokeMethod(strip, "UpdateStates", Qt::QueuedConnection);
		break;
	default:
		break;
	}
}

void CWSceneStrip::Rebuild()
{
	struct obs_frontend_source_list scenes = {};
	obs_frontend_get_scenes(&scenes);

	// keep tiles that are still the same scene in the same place, so pictures do not flicker
	bool same = scenes.sources.num == tiles.size();
	for (size_t i = 0; same && i < scenes.sources.num; i++) {
		OBSSourceAutoRelease s = obs_weak_source_get_source(tiles[i]->weak);
		same = s.Get() == scenes.sources.array[i] &&
		       tiles[i]->name == QString::fromUtf8(obs_source_get_name(scenes.sources.array[i]));
	}
	if (!same) {
		for (CWSceneTile *t : tiles)
			delete t;
		tiles.clear();
		for (size_t i = 0; i < scenes.sources.num; i++) {
			auto *t = new CWSceneTile(scenes.sources.array[i], (int)i + 1, area);
			connect(t, &CWSceneTile::Clicked, this, &CWSceneStrip::OnClicked);
			connect(t, &CWSceneTile::DoubleClicked, this, &CWSceneStrip::OnDoubleClicked);
			connect(t, &CWSceneTile::MenuRequested, this, &CWSceneStrip::OnMenu);
			t->show();
			tiles.push_back(t);
		}
	}
	obs_frontend_source_list_free(&scenes);
	Relayout();
	UpdateStates();
}

void CWSceneStrip::UpdateStates()
{
	OBSSourceAutoRelease program = obs_frontend_get_current_scene();
	bool studio = obs_frontend_preview_program_mode_active();
	OBSSourceAutoRelease preview = studio ? obs_frontend_get_current_preview_scene() : nullptr;
	for (CWSceneTile *t : tiles) {
		OBSSourceAutoRelease s = obs_weak_source_get_source(t->weak);
		bool live = s && s.Get() == program.Get();
		bool ready = studio && s && s.Get() == preview.Get() && !live;
		t->SetState(live, ready);
	}
}

void CWSceneStrip::resizeEvent(QResizeEvent *event)
{
	QFrame::resizeEvent(event);
	Relayout();
}

// lay the pictures out in a row; if there are many, make them smaller, then use more rows
void CWSceneStrip::Relayout()
{
	const int margin = 8, gap = 8, titleH = 20, labelH = 26;
	const int maxW = 210, minW = 140;
	int W = std::max(200, width() - 2 * margin);
	int n = (int)tiles.size() + 1;

	int tileW = maxW, cols = n, rows = 1;
	if (n * maxW + (n - 1) * gap > W) {
		tileW = (W - (n - 1) * gap) / n;
		if (tileW < minW) {
			cols = std::max(1, (W + gap) / (minW + gap));
			rows = (n + cols - 1) / cols;
			tileW = (W - (cols - 1) * gap) / cols;
		}
	}
	int tileH = tileW * 9 / 16 + labelH;

	title->setGeometry(margin, 4, W, titleH);
	area->setGeometry(margin, 4 + titleH + 2, W, rows * tileH + (rows - 1) * gap);
	for (int i = 0; i < n; i++) {
		int r = i / cols, c = i % cols;
		QRect g(c * (tileW + gap), r * (tileH + gap), tileW, tileH);
		if (i < (int)tiles.size())
			tiles[i]->setGeometry(g);
		else
			addButton->setGeometry(QRect(g.x(), g.y(), std::min(110, tileW), tileH));
	}
	int h = 4 + titleH + 2 + rows * tileH + (rows - 1) * gap + margin;
	if (minimumHeight() != h || maximumHeight() != h)
		setFixedHeight(h);
}

void CWSceneStrip::OnClicked(CWSceneTile *tile)
{
	OBSSourceAutoRelease s = obs_weak_source_get_source(tile->weak);
	if (!s)
		return;
	if (obs_frontend_preview_program_mode_active())
		obs_frontend_set_current_preview_scene(s);
	else
		obs_frontend_set_current_scene(s);
}

void CWSceneStrip::OnDoubleClicked(CWSceneTile *tile)
{
	OBSSourceAutoRelease s = obs_weak_source_get_source(tile->weak);
	if (s)
		obs_frontend_set_current_scene(s); // in Preview/Live mode this puts it on air with the transition
}

void CWSceneStrip::OnMenu(CWSceneTile *tile)
{
	OBSSourceAutoRelease s = obs_weak_source_get_source(tile->weak);
	if (!s)
		return;
	QObject *main = static_cast<QObject *>(obs_frontend_get_main_window());
	bool studio = obs_frontend_preview_program_mode_active();
	if (studio)
		obs_frontend_set_current_preview_scene(s); // the scene options work on the chosen scene

	QMenu menu(this);
	QAction *ready = menu.addAction(QStringLiteral("Get ready (Preview)"));
	ready->setEnabled(studio);
	QAction *live = menu.addAction(QStringLiteral("Go live now"));
	menu.addSeparator();
	QAction *rename = menu.addAction(QStringLiteral("Rename…"));
	QAction *dup = menu.addAction(QStringLiteral("Duplicate"));
	QAction *filters = menu.addAction(QStringLiteral("Filters"));
	QAction *del = menu.addAction(QStringLiteral("Delete"));
	del->setEnabled(studio);
	menu.addSeparator();
	QAction *add = menu.addAction(QStringLiteral("Add a new scene"));

	QAction *chosen = menu.exec(QCursor::pos());
	if (!chosen)
		return;
	if (chosen == ready) {
		obs_frontend_set_current_preview_scene(s);
	} else if (chosen == live) {
		obs_frontend_set_current_scene(s);
	} else if (chosen == rename) {
		bool ok = false;
		QString cur = QString::fromUtf8(obs_source_get_name(s));
		QString nn = QInputDialog::getText(this, QStringLiteral("Rename scene"), QStringLiteral("New name:"),
						   QLineEdit::Normal, cur, &ok)
				     .trimmed();
		if (ok && !nn.isEmpty() && nn != cur) {
			OBSSourceAutoRelease existing = obs_get_source_by_name(nn.toUtf8().constData());
			if (existing)
				QMessageBox::warning(this, QStringLiteral("Rename scene"),
						     QStringLiteral("There is already something with that name."));
			else
				obs_source_set_name(s, nn.toUtf8().constData());
		}
	} else if (chosen == dup) {
		QMetaObject::invokeMethod(main, "DuplicateSelectedScene");
	} else if (chosen == filters) {
		QMetaObject::invokeMethod(main, "OpenSceneFilters");
	} else if (chosen == del) {
		QMetaObject::invokeMethod(main, "RemoveSelectedScene");
	} else if (chosen == add) {
		QMetaObject::invokeMethod(main, "on_actionAddScene_triggered");
	}
}
#include "moc_CWSceneStrip.cpp"
