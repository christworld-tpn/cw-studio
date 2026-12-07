#include "CWSceneStrip.hpp"

#include <widgets/OBSQTDisplay.hpp>
#include <utility/display-helpers.hpp>

#include <QButtonGroup>
#include <QComboBox>
#include <QDialog>
#include <QDialogButtonBox>
#include <QEvent>
#include <QGridLayout>
#include <QHBoxLayout>
#include <QInputDialog>
#include <QLabel>
#include <QMenu>
#include <QMessageBox>
#include <QMouseEvent>
#include <QPushButton>
#include <QRadioButton>
#include <QResizeEvent>
#include <QSpinBox>
#include <QVBoxLayout>

#include <obs-audio-controls.h>
#include <util/config-file.h>

#include <algorithm>
#include <cmath>
#include <set>

/* ======================= one live picture ======================= */

CWTile::CWTile(obs_source_t *source, const QString &title_, QWidget *parent) : QFrame(parent), title(title_)
{
	weak = OBSGetWeakRef(source);
	name = QString::fromUtf8(obs_source_get_name(source));
	setObjectName("cwTile");
	setCursor(Qt::PointingHandCursor);

	auto *lay = new QVBoxLayout(this);
	lay->setContentsMargins(3, 3, 3, 3);
	lay->setSpacing(2);

	display = new OBSQTDisplay(this);
	display->setMinimumSize(60, 34);
	display->setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Expanding);
	lay->addWidget(display, 1);

	label = new QLabel(this);
	label->setFixedHeight(18);
	label->setStyleSheet("QLabel{color:#e8e8ea;font-weight:600;font-size:12px;padding:0 3px;background:transparent;}");
	lay->addWidget(label);

	display->installEventFilter(this);
	label->installEventFilter(this);

	connect(display, &OBSQTDisplay::DisplayCreated, this,
		[this]() { obs_display_add_draw_callback(display->GetDisplay(), CWTile::Draw, this); });

	// keep cameras and videos running while their picture is shown here
	obs_source_inc_showing(source);
	SetState(false, false);
}

CWTile::~CWTile()
{
	if (display && display->GetDisplay())
		obs_display_remove_draw_callback(display->GetDisplay(), CWTile::Draw, this);
	OBSSourceAutoRelease src = obs_weak_source_get_source(weak);
	if (src)
		obs_source_dec_showing(src);
}

void CWTile::Draw(void *data, uint32_t cx, uint32_t cy)
{
	CWTile *t = static_cast<CWTile *>(data);
	OBSSourceAutoRelease src = obs_weak_source_get_source(t->weak);
	if (!src)
		return;

	uint32_t sw = obs_source_get_width(src);
	uint32_t sh = obs_source_get_height(src);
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

void CWTile::SetTitle(const QString &t)
{
	title = t;
	UpdateLabel();
}

void CWTile::SetState(bool live_, bool ready_)
{
	if (live_ == live && ready_ == ready && !label->text().isEmpty())
		return;
	live = live_;
	ready = ready_;
	const char *border = live ? "#e5484d" : ready ? "#2ea043" : "#3a3d45";
	setStyleSheet(QString("QFrame#cwTile{border:3px solid %1;border-radius:6px;background:#000;}"
			      "QFrame#cwTile:hover{border-color:%2;}")
			      .arg(border)
			      .arg(live ? "#e5484d" : ready ? "#2ea043" : "#8a8f99"));
	UpdateLabel();
}

void CWTile::UpdateLabel()
{
	QString tag = live ? "<span style='color:#ff6b6f'>&#9679; LIVE</span>&nbsp; "
			   : ready ? "<span style='color:#5bd17a'>READY</span>&nbsp; "
				   : "";
	label->setText(tag + title.toHtmlEscaped());
	label->setToolTip(name);
}

bool CWTile::eventFilter(QObject *obj, QEvent *event)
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

/* lay pictures out: largest size where everything fits */
void CWLayoutTiles(QWidget *area, const std::vector<QWidget *> &items, int maxW, int minW, int labelH, int gap,
		   bool fitHeight, int &outHeight)
{
	int W = std::max(80, area->width());
	int H = std::max(60, area->height());
	int n = (int)items.size();
	if (!n) {
		outHeight = 0;
		return;
	}
	int bestCols = 1, bestW = 0;
	for (int cols = 1; cols <= n; cols++) {
		int w = std::min(maxW, (W - gap * (cols - 1)) / cols);
		if (w < 40)
			break;
		int rows = (n + cols - 1) / cols;
		int h = rows * (w * 9 / 16 + labelH) + (rows - 1) * gap;
		bool fits = fitHeight ? h <= H : (w >= minW || cols == 1);
		if (fitHeight) {
			if (fits && w > bestW) {
				bestW = w;
				bestCols = cols;
			}
		} else if (fits) {
			// one row if the pictures stay big enough, otherwise more rows
			bestCols = cols;
			bestW = w;
			if (cols * (w + gap) - gap <= W && cols == n)
				break;
		}
	}
	if (!bestW) { // nothing fits: use the smallest pictures
		int cols = std::max(1, (W + gap) / (minW + gap));
		bestCols = std::min(cols, n);
		bestW = (W - gap * (bestCols - 1)) / bestCols;
	}
	int tileH = bestW * 9 / 16 + labelH;
	for (int i = 0; i < n; i++) {
		int r = i / bestCols, c = i % bestCols;
		items[i]->setGeometry(c * (bestW + gap), r * (tileH + gap), bestW, tileH);
	}
	int rows = (n + bestCols - 1) / bestCols;
	outHeight = rows * tileH + (rows - 1) * gap;
}

/* ======================= scenes ======================= */

CWSceneStrip::CWSceneStrip(QWidget *parent) : QFrame(parent)
{
	setObjectName("cwSceneStrip");
	setStyleSheet("QFrame#cwSceneStrip{background:transparent;border:0;}");
	area = new QWidget(this);
	addButton = new QPushButton(QStringLiteral("+ Add a scene"), area);
	addButton->setStyleSheet("QPushButton{font-size:13px;color:#8a8f99;border:2px dashed #3a3d45;border-radius:6px;"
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
	Clear();
}

void CWSceneStrip::Clear()
{
	for (CWTile *t : tiles)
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
		strip->Clear();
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
	bool same = scenes.sources.num == tiles.size();
	for (size_t i = 0; same && i < scenes.sources.num; i++) {
		OBSSourceAutoRelease s = obs_weak_source_get_source(tiles[i]->weak);
		same = s.Get() == scenes.sources.array[i] &&
		       tiles[i]->name == QString::fromUtf8(obs_source_get_name(scenes.sources.array[i]));
	}
	if (!same) {
		Clear();
		for (size_t i = 0; i < scenes.sources.num; i++) {
			obs_source_t *s = scenes.sources.array[i];
			QString t = QString::number(i + 1) + QString::fromUtf8(" \xC2\xB7 ") +
				    QString::fromUtf8(obs_source_get_name(s));
			auto *tile = new CWTile(s, t, area);
			connect(tile, &CWTile::Clicked, this, &CWSceneStrip::OnClicked);
			connect(tile, &CWTile::DoubleClicked, this, &CWSceneStrip::OnDoubleClicked);
			connect(tile, &CWTile::MenuRequested, this, &CWSceneStrip::OnMenu);
			tile->show();
			tiles.push_back(tile);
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
	QString programName = program ? QString::fromUtf8(obs_source_get_name(program)) : QString();
	for (CWTile *t : tiles) {
		OBSSourceAutoRelease s = obs_weak_source_get_source(t->weak);
		bool live = s && (s.Get() == program.Get() || t->name == programName);
		bool ready = studio && s && s.Get() == preview.Get() && !live;
		t->SetState(live, ready);
	}
}

void CWSceneStrip::resizeEvent(QResizeEvent *event)
{
	QFrame::resizeEvent(event);
	Relayout();
}

void CWSceneStrip::Relayout()
{
	area->setGeometry(4, 4, std::max(60, width() - 8), std::max(60, height() - 8));
	std::vector<QWidget *> items(tiles.begin(), tiles.end());
	items.push_back(addButton);
	int h = 0;
	CWLayoutTiles(area, items, 320, 110, 24, 7, true, h);
	// the add button is a slim bar
	QRect g = addButton->geometry();
	addButton->setGeometry(g.x(), g.y(), g.width(), std::min(g.height(), 34));
}

void CWSceneStrip::OnClicked(CWTile *tile)
{
	OBSSourceAutoRelease s = obs_weak_source_get_source(tile->weak);
	if (!s)
		return;
	if (obs_frontend_preview_program_mode_active())
		obs_frontend_set_current_preview_scene(s);
	else
		obs_frontend_set_current_scene(s);
}

void CWSceneStrip::OnDoubleClicked(CWTile *tile)
{
	OBSSourceAutoRelease s = obs_weak_source_get_source(tile->weak);
	if (s)
		obs_frontend_set_current_scene(s);
}

void CWSceneStrip::OnMenu(CWTile *tile)
{
	OBSSourceAutoRelease s = obs_weak_source_get_source(tile->weak);
	if (!s)
		return;
	QObject *main = static_cast<QObject *>(obs_frontend_get_main_window());
	bool studio = obs_frontend_preview_program_mode_active();
	if (studio)
		obs_frontend_set_current_preview_scene(s);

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

/* ======================= cameras and Self mode ======================= */

struct CWMicMeter {
	obs_volmeter_t *vm = nullptr;
	std::atomic<float> level{-100.0f};
	static void Update(void *param, const float magnitude[MAX_AUDIO_CHANNELS], const float[MAX_AUDIO_CHANNELS],
			   const float[MAX_AUDIO_CHANNELS])
	{
		CWMicMeter *m = static_cast<CWMicMeter *>(param);
		float best = -100.0f;
		for (int i = 0; i < MAX_AUDIO_CHANNELS; i++)
			if (std::isfinite(magnitude[i]) && magnitude[i] > best)
				best = magnitude[i];
		m->level = best;
	}
	explicit CWMicMeter(obs_source_t *src)
	{
		vm = obs_volmeter_create(OBS_FADER_LOG);
		obs_volmeter_attach_source(vm, src);
		obs_volmeter_add_callback(vm, CWMicMeter::Update, this);
	}
	~CWMicMeter()
	{
		obs_volmeter_remove_callback(vm, CWMicMeter::Update, this);
		obs_volmeter_destroy(vm);
	}
};

static config_t *Cfg()
{
	return obs_frontend_get_user_config();
}
static const char *SECTION = "CWSelfMode";

bool CWCameraStrip::IsCameraKind(obs_source_t *source)
{
	if (!source || !(obs_source_get_output_flags(source) & OBS_SOURCE_VIDEO))
		return false;
	static const std::set<std::string> kinds = {
		"dshow_input",     "av_capture_input",   "av_capture_input_v2",   "v4l2_input",       "ffmpeg_source",
		"vlc_source",      "ndi_source",         "decklink-input",        "monitor_capture",  "window_capture",
		"game_capture",    "screen_capture",     "macos-avcapture",       "macos-avcapture-fast",
		"wasapi_process_output_capture_video", "aja_source",     "obs_virtualcam"};
	const char *id = obs_source_get_unversioned_id(source);
	return id && kinds.count(id);
}

CWCameraStrip::CWCameraStrip(QWidget *parent) : QFrame(parent)
{
	setObjectName("cwCameraStrip");
	setStyleSheet("QFrame#cwCameraStrip{background:#202227;border:1px solid #2f3238;border-radius:6px;}");

	title = new QLabel(this);
	title->setStyleSheet("QLabel{color:#c8c8cc;font-size:12px;font-weight:600;background:transparent;}");
	selfButton = new QPushButton(QStringLiteral("SELF MODE: OFF"), this);
	selfButton->setToolTip(QStringLiteral("Self mode: the camera of whoever is speaking goes live by itself"));
	selfSettings = new QPushButton(QStringLiteral("Self mode settings"), this);
	area = new QWidget(this);
	empty = new QLabel(QStringLiteral("No cameras in this scene yet. Add a camera or video to the scene (Sources → +) "
					  "and it will appear here."),
			   area);
	empty->setWordWrap(true);
	empty->setStyleSheet("QLabel{color:#9a9ea8;background:transparent;}");

	connect(selfButton, &QPushButton::clicked, this, [this]() { SetSelf(!selfOn); });
	connect(selfSettings, &QPushButton::clicked, this, [this]() { SelfSettings(); });
	SetSelf(false);

	obs_frontend_add_event_callback(CWCameraStrip::FrontendEvent, this);
	connect(&refreshTimer, &QTimer::timeout, this, &CWCameraStrip::Refresh);
	refreshTimer.start(700);
	connect(&selfTimer, &QTimer::timeout, this, &CWCameraStrip::SelfTick);
	selfTimer.start(100);
	QMetaObject::invokeMethod(this, "Refresh", Qt::QueuedConnection);
}

CWCameraStrip::~CWCameraStrip()
{
	obs_frontend_remove_event_callback(CWCameraStrip::FrontendEvent, this);
	refreshTimer.stop();
	selfTimer.stop();
	meters.clear();
	Clear();
}

void CWCameraStrip::Clear()
{
	for (CWTile *t : tiles)
		delete t;
	tiles.clear();
}

void CWCameraStrip::FrontendEvent(enum obs_frontend_event event, void *data)
{
	CWCameraStrip *strip = static_cast<CWCameraStrip *>(data);
	switch (event) {
	case OBS_FRONTEND_EVENT_SCENE_CHANGED:
		QMetaObject::invokeMethod(strip, [strip]() { strip->RecordLive(); strip->Refresh(); },
					  Qt::QueuedConnection);
		break;
	case OBS_FRONTEND_EVENT_PREVIEW_SCENE_CHANGED:
	case OBS_FRONTEND_EVENT_SCENE_LIST_CHANGED:
	case OBS_FRONTEND_EVENT_STUDIO_MODE_ENABLED:
	case OBS_FRONTEND_EVENT_STUDIO_MODE_DISABLED:
	case OBS_FRONTEND_EVENT_FINISHED_LOADING:
		QMetaObject::invokeMethod(strip, "Refresh", Qt::QueuedConnection);
		break;
	case OBS_FRONTEND_EVENT_SCENE_COLLECTION_CLEANUP:
	case OBS_FRONTEND_EVENT_EXIT:
		strip->selfTimer.stop();
		strip->refreshTimer.stop();
		strip->meters.clear();
		strip->Clear();
		break;
	default:
		break;
	}
}

OBSSource CWCameraStrip::ActiveScene()
{
	if (obs_frontend_preview_program_mode_active()) {
		OBSSourceAutoRelease p = obs_frontend_get_current_preview_scene();
		return OBSSource(p.Get());
	}
	OBSSourceAutoRelease p = obs_frontend_get_current_scene();
	return OBSSource(p.Get());
}

struct CamItem {
	obs_sceneitem_t *item;
	obs_source_t *source;
};

static std::vector<CamItem> CameraItems(obs_source_t *sceneSource)
{
	std::vector<CamItem> out;
	obs_scene_t *scene = obs_scene_from_source(sceneSource);
	if (!scene)
		return out;
	obs_scene_enum_items(
		scene,
		[](obs_scene_t *, obs_sceneitem_t *item, void *param) {
			obs_source_t *src = obs_sceneitem_get_source(item);
			if (CWCameraStrip::IsCameraKind(src))
				static_cast<std::vector<CamItem> *>(param)->push_back({item, src});
			return true;
		},
		&out);
	return out;
}

void CWCameraStrip::RecordLive()
{
	// which camera is showing in the scene that is now on air
	OBSSourceAutoRelease program = obs_frontend_get_current_scene();
	if (!program)
		return;
	OBSSourceAutoRelease original = obs_get_source_by_name(obs_source_get_name(program));
	obs_source_t *scene = original ? original.Get() : program.Get();
	for (const CamItem &c : CameraItems(scene)) {
		if (obs_sceneitem_visible(c.item)) {
			liveCamera = OBSGetWeakRef(c.source);
			return;
		}
	}
}

void CWCameraStrip::Refresh()
{
	OBSSource scene = ActiveScene();
	std::vector<CamItem> cams = scene ? CameraItems(scene) : std::vector<CamItem>();
	title->setText(scene ? QString::fromUtf8("CAMERAS in \xE2\x80\x9C%1\xE2\x80\x9D \xE2\x80\x94 click: ready \xC2\xB7 "
						 "double-click: live")
				       .arg(QString::fromUtf8(obs_source_get_name(scene)))
			     : QStringLiteral("CAMERAS"));

	bool same = cams.size() == tiles.size();
	for (size_t i = 0; same && i < cams.size(); i++) {
		OBSSourceAutoRelease s = obs_weak_source_get_source(tiles[i]->weak);
		same = s.Get() == cams[i].source && tiles[i]->name == QString::fromUtf8(obs_source_get_name(cams[i].source));
	}
	if (!same) {
		Clear();
		for (const CamItem &c : cams) {
			auto *tile = new CWTile(c.source, QString::fromUtf8(obs_source_get_name(c.source)), area);
			connect(tile, &CWTile::Clicked, this, &CWCameraStrip::OnClicked);
			connect(tile, &CWTile::DoubleClicked, this, &CWCameraStrip::OnDoubleClicked);
			connect(tile, &CWTile::MenuRequested, this, &CWCameraStrip::OnMenu);
			tile->show();
			tiles.push_back(tile);
		}
		Relayout();
		SyncMeters();
	}
	empty->setVisible(tiles.empty());

	if (!liveCamera)
		RecordLive();
	OBSSourceAutoRelease live = obs_weak_source_get_source(liveCamera);
	bool studio = obs_frontend_preview_program_mode_active();
	for (size_t i = 0; i < tiles.size() && i < cams.size(); i++) {
		bool isLive = live && cams[i].source == live.Get();
		bool ready = studio && obs_sceneitem_visible(cams[i].item) && !isLive;
		tiles[i]->SetState(isLive, ready);
	}
}

void CWCameraStrip::resizeEvent(QResizeEvent *event)
{
	QFrame::resizeEvent(event);
	Relayout();
}

void CWCameraStrip::Relayout()
{
	const int m = 8, headH = 26;
	int W = std::max(100, width() - 2 * m);
	title->setGeometry(m, 4, std::max(60, W - 330), headH - 4);
	selfSettings->setGeometry(m + W - 150, 3, 150, headH - 4);
	selfButton->setGeometry(m + W - 150 - 6 - 160, 3, 160, headH - 4);
	area->setGeometry(m, headH + 4, W, std::max(60, height() - headH - 4 - m));
	empty->setGeometry(0, 0, area->width(), 40);
	std::vector<QWidget *> items(tiles.begin(), tiles.end());
	int h = 0;
	CWLayoutTiles(area, items, 260, 120, 22, 8, true, h);
}

void CWCameraStrip::ShowCamera(obs_source_t *camera, bool goLive)
{
	OBSSource scene = ActiveScene();
	if (!scene || !camera)
		return;
	bool studio = obs_frontend_preview_program_mode_active();
	for (const CamItem &c : CameraItems(scene))
		obs_sceneitem_set_visible(c.item, c.source == camera);
	if (studio && goLive)
		obs_frontend_set_current_scene(scene); // GO LIVE with the chosen transition
	if (!studio) {
		liveCamera = OBSGetWeakRef(camera);
	}
	Refresh();
}

void CWCameraStrip::OnClicked(CWTile *tile)
{
	OBSSourceAutoRelease s = obs_weak_source_get_source(tile->weak);
	if (s)
		ShowCamera(s, false);
}

void CWCameraStrip::OnDoubleClicked(CWTile *tile)
{
	OBSSourceAutoRelease s = obs_weak_source_get_source(tile->weak);
	if (s)
		ShowCamera(s, true);
}

void CWCameraStrip::OnMenu(CWTile *tile)
{
	OBSSourceAutoRelease s = obs_weak_source_get_source(tile->weak);
	if (!s)
		return;
	QMenu menu(this);
	QAction *ready = menu.addAction(QStringLiteral("Get ready (Preview)"));
	QAction *live = menu.addAction(QStringLiteral("Go live now"));
	menu.addSeparator();
	QAction *rename = menu.addAction(QStringLiteral("Rename camera…"));
	QAction *props = menu.addAction(QStringLiteral("Camera settings…"));
	QAction *filters = menu.addAction(QStringLiteral("Filters"));
	menu.addSeparator();
	QAction *self = menu.addAction(QStringLiteral("Self mode settings…"));
	QAction *chosen = menu.exec(QCursor::pos());
	if (!chosen)
		return;
	if (chosen == ready) {
		ShowCamera(s, false);
	} else if (chosen == live) {
		ShowCamera(s, true);
	} else if (chosen == rename) {
		bool ok = false;
		QString cur = QString::fromUtf8(obs_source_get_name(s));
		QString nn = QInputDialog::getText(this, QStringLiteral("Rename camera"), QStringLiteral("New name:"),
						   QLineEdit::Normal, cur, &ok)
				     .trimmed();
		if (ok && !nn.isEmpty() && nn != cur) {
			OBSSourceAutoRelease existing = obs_get_source_by_name(nn.toUtf8().constData());
			if (existing) {
				QMessageBox::warning(this, QStringLiteral("Rename camera"),
						     QStringLiteral("There is already something with that name."));
			} else {
				// keep Self mode's microphone link with the new name
				std::string oldKey = "mic." + cur.toStdString(), newKey = "mic." + nn.toStdString();
				const char *mic = config_get_string(Cfg(), SECTION, oldKey.c_str());
				if (mic && *mic)
					config_set_string(Cfg(), SECTION, newKey.c_str(), mic);
				const char *wide = config_get_string(Cfg(), SECTION, "wide");
				if (wide && cur == QString::fromUtf8(wide))
					config_set_string(Cfg(), SECTION, "wide", nn.toUtf8().constData());
				obs_source_set_name(s, nn.toUtf8().constData());
				Refresh();
			}
		}
	} else if (chosen == props) {
		obs_frontend_open_source_properties(s);
	} else if (chosen == filters) {
		obs_frontend_open_source_filters(s);
	} else if (chosen == self) {
		SelfSettings();
	}
}

/* ---------- Self mode ---------- */

void CWCameraStrip::SetSelf(bool on)
{
	if (on) {
		bool any = false;
		for (CWTile *t : tiles) {
			std::string key = "mic." + t->name.toStdString();
			const char *mic = config_get_string(Cfg(), SECTION, key.c_str());
			if (mic && *mic)
				any = true;
		}
		if (!any) {
			SelfSettings();
			for (CWTile *t : tiles) {
				std::string key = "mic." + t->name.toStdString();
				const char *mic = config_get_string(Cfg(), SECTION, key.c_str());
				if (mic && *mic)
					any = true;
			}
			if (!any)
				on = false;
		}
	}
	selfOn = on;
	candidateFor = quietFor = 0.0;
	shotFor = 100.0;
	selfCandidate.clear();
	selfButton->setText(on ? QStringLiteral("SELF MODE: ON") : QStringLiteral("SELF MODE: OFF"));
	selfButton->setStyleSheet(on ? "QPushButton{background:#c87a4a;color:#fff;font-weight:800;border:1px solid "
				       "#c87a4a;border-radius:6px;}"
				     : "QPushButton{background:#2a2c33;color:#c8c8cc;font-weight:700;border:1px solid "
				       "#3a3d45;border-radius:6px;}QPushButton:hover{border-color:#c87a4a;}");
	SyncMeters();
}

void CWCameraStrip::SyncMeters()
{
	std::set<std::string> want;
	if (selfOn) {
		for (CWTile *t : tiles) {
			std::string key = "mic." + t->name.toStdString();
			const char *mic = config_get_string(Cfg(), SECTION, key.c_str());
			if (mic && *mic)
				want.insert(mic);
		}
	}
	for (auto it = meters.begin(); it != meters.end();) {
		if (!want.count(it->first))
			it = meters.erase(it);
		else
			++it;
	}
	for (const std::string &name : want) {
		if (meters.count(name))
			continue;
		OBSSourceAutoRelease src = obs_get_source_by_name(name.c_str());
		if (src)
			meters[name] = std::make_unique<CWMicMeter>(src);
	}
}

void CWCameraStrip::SelfTick()
{
	if (!selfOn || tiles.empty())
		return;
	const double dt = 0.1, threshold = -40.0;
	int hold = (int)config_get_int(Cfg(), SECTION, "hold");
	int quiet = (int)config_get_int(Cfg(), SECTION, "quiet");
	int widecut = (int)config_get_int(Cfg(), SECTION, "widecut");
	if (hold <= 0)
		hold = 4;
	if (quiet <= 0)
		quiet = 3;
	const char *wideName = config_get_string(Cfg(), SECTION, "wide");
	std::string wide = wideName ? wideName : "";

	// who is loudest?
	std::string loudest;
	double best = threshold, second = -100.0;
	for (CWTile *t : tiles) {
		std::string key = "mic." + t->name.toStdString();
		const char *mic = config_get_string(Cfg(), SECTION, key.c_str());
		if (!mic || !*mic || !meters.count(mic))
			continue;
		double lv = meters[mic]->level.load();
		if (lv > best) {
			second = best;
			best = lv;
			loudest = t->name.toStdString();
		} else if (lv > second) {
			second = lv;
		}
	}
	if (!loudest.empty() && best - second < 3.0 && second > threshold)
		loudest.clear(); // two people equally loud: do not jump around

	OBSSourceAutoRelease liveSrc = obs_weak_source_get_source(liveCamera);
	std::string live = liveSrc ? obs_source_get_name(liveSrc) : "";
	shotFor += dt;

	auto go = [&](const std::string &name) {
		for (CWTile *t : tiles) {
			if (t->name.toStdString() != name)
				continue;
			OBSSourceAutoRelease s = obs_weak_source_get_source(t->weak);
			if (s) {
				// Self mode works on the scene that is on air
				if (obs_frontend_preview_program_mode_active()) {
					OBSSourceAutoRelease program = obs_frontend_get_current_scene();
					OBSSourceAutoRelease original =
						program ? obs_get_source_by_name(obs_source_get_name(program)) : nullptr;
					if (original)
						obs_frontend_set_current_preview_scene(original);
				}
				ShowCamera(s, true);
				shotFor = 0.0;
			}
			return;
		}
	};

	if (!loudest.empty()) {
		quietFor = 0.0;
		if (loudest != selfCandidate) {
			selfCandidate = loudest;
			candidateFor = 0.0;
		} else {
			candidateFor += dt;
		}
		if (loudest != live && candidateFor >= 0.8 && shotFor >= hold)
			go(loudest);
		else if (loudest == live && widecut > 0 && shotFor >= widecut && !wide.empty() && wide != live)
			go(wide);
	} else {
		selfCandidate.clear();
		candidateFor = 0.0;
		quietFor += dt;
		if (!wide.empty() && wide != live && quietFor >= quiet && shotFor >= hold)
			go(wide);
	}
}

void CWCameraStrip::SelfSettings()
{
	QDialog dlg(this);
	dlg.setWindowTitle(QStringLiteral("Self mode settings"));
	auto *v = new QVBoxLayout(&dlg);
	auto *intro = new QLabel(QStringLiteral("Choose the microphone for each camera. When someone speaks into a "
						"microphone, its camera goes live by itself.\nChoose a wide shot for "
						"when nobody is speaking."),
				 &dlg);
	intro->setWordWrap(true);
	v->addWidget(intro);

	// audio sources
	std::vector<std::string> mics;
	obs_enum_sources(
		[](void *param, obs_source_t *s) {
			if (obs_source_get_output_flags(s) & OBS_SOURCE_AUDIO)
				static_cast<std::vector<std::string> *>(param)->push_back(obs_source_get_name(s));
			return true;
		},
		&mics);

	auto *grid = new QGridLayout();
	grid->addWidget(new QLabel(QStringLiteral("<b>Camera</b>")), 0, 0);
	grid->addWidget(new QLabel(QStringLiteral("<b>Microphone</b>")), 0, 1);
	grid->addWidget(new QLabel(QStringLiteral("<b>Wide shot</b>")), 0, 2);
	auto *wideGroup = new QButtonGroup(&dlg);
	const char *wideName = config_get_string(Cfg(), SECTION, "wide");
	QString wide = wideName ? QString::fromUtf8(wideName) : QString();
	std::vector<QComboBox *> boxes;
	int row = 1;
	for (CWTile *t : tiles) {
		grid->addWidget(new QLabel(t->name), row, 0);
		auto *cb = new QComboBox();
		cb->addItem(QStringLiteral("— none —"), QString());
		std::string key = "mic." + t->name.toStdString();
		const char *cur = config_get_string(Cfg(), SECTION, key.c_str());
		for (const std::string &m : mics) {
			cb->addItem(QString::fromStdString(m), QString::fromStdString(m));
			if (cur && m == cur)
				cb->setCurrentIndex(cb->count() - 1);
		}
		grid->addWidget(cb, row, 1);
		boxes.push_back(cb);
		auto *rb = new QRadioButton();
		rb->setChecked(t->name == wide);
		wideGroup->addButton(rb, row - 1);
		grid->addWidget(rb, row, 2, Qt::AlignCenter);
		row++;
	}
	auto *noWide = new QRadioButton(QStringLiteral("No wide shot"));
	noWide->setChecked(wide.isEmpty());
	wideGroup->addButton(noWide, 999);
	grid->addWidget(noWide, row, 2);
	v->addLayout(grid);

	auto spin = [&](const QString &text, const char *key, int def, int lo, int hi) {
		auto *h = new QHBoxLayout();
		h->addWidget(new QLabel(text));
		auto *sp = new QSpinBox();
		sp->setRange(lo, hi);
		int val = (int)config_get_int(Cfg(), SECTION, key);
		sp->setValue(val > 0 ? val : def);
		if (lo == 0)
			sp->setValue(val);
		h->addWidget(sp);
		v->addLayout(h);
		return sp;
	};
	QSpinBox *hold = spin(QStringLiteral("Keep each shot at least (seconds):"), "hold", 4, 2, 60);
	QSpinBox *quiet = spin(QStringLiteral("Go to the wide shot after this many quiet seconds:"), "quiet", 3, 1, 60);
	QSpinBox *widecut =
		spin(QStringLiteral("During a long talk, show the wide shot every (seconds, 0 = never):"), "widecut", 0, 0, 600);

	auto *bb = new QDialogButtonBox(QDialogButtonBox::Ok | QDialogButtonBox::Cancel);
	connect(bb, &QDialogButtonBox::accepted, &dlg, &QDialog::accept);
	connect(bb, &QDialogButtonBox::rejected, &dlg, &QDialog::reject);
	v->addWidget(bb);

	if (dlg.exec() != QDialog::Accepted)
		return;
	for (size_t i = 0; i < tiles.size(); i++) {
		std::string key = "mic." + tiles[i]->name.toStdString();
		config_set_string(Cfg(), SECTION, key.c_str(), boxes[i]->currentData().toString().toUtf8().constData());
	}
	int w = wideGroup->checkedId();
	config_set_string(Cfg(), SECTION, "wide",
			  (w >= 0 && w < (int)tiles.size()) ? tiles[(size_t)w]->name.toUtf8().constData() : "");
	config_set_int(Cfg(), SECTION, "hold", hold->value());
	config_set_int(Cfg(), SECTION, "quiet", quiet->value());
	config_set_int(Cfg(), SECTION, "widecut", widecut->value());
	config_save_safe(Cfg(), "tmp", nullptr);
	SyncMeters();
}

#include "moc_CWSceneStrip.cpp"
