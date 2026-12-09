#include "CWSceneStrip.hpp"

#include <graphics/vec4.h>
#include <cstring>
#include <QPainter>
#include <mutex>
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

/* ======================= small live copies of sources =======================
   Once every few frames the graphics thread draws each tile's source into a small texture and copies it
   back (one frame later, so it never waits for the graphics card). Qt then paints that copy. */

namespace {
struct ThumbJob {
	OBSWeakSource src;
	int w = 0, h = 0;                // wanted size (set by Qt)
	gs_texrender_t *tr = nullptr;
	gs_stagesurf_t *ss = nullptr;
	int ssW = 0, ssH = 0;
	bool staged = false;
	QImage img;
};
struct Thumbs {
	std::mutex m;
	std::map<CWTile *, ThumbJob> jobs;
	std::vector<std::pair<gs_texrender_t *, gs_stagesurf_t *>> trash;
	bool registered = false;
	int frame = 0;
};
Thumbs &T()
{
	static Thumbs t;
	return t;
}

void RenderInto(ThumbJob &j, obs_source_t *src)
{
	uint32_t sw = obs_source_get_width(src), sh = obs_source_get_height(src);
	if (!sw || !sh) {
		struct obs_video_info ovi;
		if (!obs_get_video_info(&ovi))
			return;
		sw = ovi.base_width;
		sh = ovi.base_height;
	}
	if (!j.tr)
		j.tr = gs_texrender_create(GS_BGRA, GS_ZS_NONE);
	if (!j.ss || j.ssW != j.w || j.ssH != j.h) {
		if (j.ss)
			gs_stagesurface_destroy(j.ss);
		j.ss = gs_stagesurface_create((uint32_t)j.w, (uint32_t)j.h, GS_BGRA);
		j.ssW = j.w;
		j.ssH = j.h;
		j.staged = false;
	}
	gs_texrender_reset(j.tr);
	if (!gs_texrender_begin(j.tr, (uint32_t)j.w, (uint32_t)j.h))
		return;
	struct vec4 black;
	vec4_set(&black, 0.0f, 0.0f, 0.0f, 1.0f);
	gs_clear(GS_CLEAR_COLOR, &black, 0.0f, 0);
	int x, y;
	float scale;
	GetScaleAndCenterPos((int)sw, (int)sh, j.w, j.h, x, y, scale);
	gs_set_viewport(x, y, (int)(scale * (float)sw), (int)(scale * (float)sh));
	gs_ortho(0.0f, (float)sw, 0.0f, (float)sh, -100.0f, 100.0f);
	gs_blend_state_push();
	gs_blend_function(GS_BLEND_ONE, GS_BLEND_INVSRCALPHA);
	obs_source_video_render(src);
	gs_blend_state_pop();
	gs_texrender_end(j.tr);
	gs_stage_texture(j.ss, gs_texrender_get_texture(j.tr));
	j.staged = true;
}

void Rendered(void *)
{
	Thumbs &t = T();
	std::lock_guard<std::mutex> lock(t.m);
	for (auto &x : t.trash) {
		if (x.first)
			gs_texrender_destroy(x.first);
		if (x.second)
			gs_stagesurface_destroy(x.second);
	}
	t.trash.clear();
	// about 10 pictures a second (every third frame at 30 fps)
	if (++t.frame % 3 != 0)
		return;
	for (auto &it : t.jobs) {
		ThumbJob &j = it.second;
		if (j.w < 8 || j.h < 8)
			continue;
		// last time's copy is ready now: hand it to Qt
		if (j.staged && j.ss) {
			uint8_t *data = nullptr;
			uint32_t ls = 0;
			if (gs_stagesurface_map(j.ss, &data, &ls)) {
				QImage img(j.ssW, j.ssH, QImage::Format_RGB32);
				for (int row = 0; row < j.ssH; row++)
					memcpy(img.scanLine(row), data + (size_t)row * ls, (size_t)j.ssW * 4);
				gs_stagesurface_unmap(j.ss);
				j.img = std::move(img);
				QMetaObject::invokeMethod(it.first->display, "update", Qt::QueuedConnection);
			}
			j.staged = false;
		}
		OBSSourceAutoRelease src = obs_weak_source_get_source(j.src);
		if (src)
			RenderInto(j, src);
	}
}

void ThumbAdd(CWTile *tile, obs_source_t *src)
{
	Thumbs &t = T();
	std::lock_guard<std::mutex> lock(t.m);
	t.jobs[tile].src = OBSGetWeakRef(src);
	if (!t.registered) {
		obs_add_main_rendered_callback(Rendered, nullptr);
		t.registered = true;
	}
}

void ThumbRemove(CWTile *tile)
{
	Thumbs &t = T();
	std::lock_guard<std::mutex> lock(t.m);
	auto it = t.jobs.find(tile);
	if (it == t.jobs.end())
		return;
	t.trash.emplace_back(it->second.tr, it->second.ss);
	t.jobs.erase(it);
}

void ThumbSize(CWTile *tile, int w, int h)
{
	// small copies are enough for a tile, and keep the laptop light
	w = std::min(w, 400);
	h = std::min(h, 225);
	Thumbs &t = T();
	std::lock_guard<std::mutex> lock(t.m);
	auto it = t.jobs.find(tile);
	if (it != t.jobs.end()) {
		it->second.w = w;
		it->second.h = h;
	}
}

QImage ThumbImage(CWTile *tile)
{
	Thumbs &t = T();
	std::lock_guard<std::mutex> lock(t.m);
	auto it = t.jobs.find(tile);
	return it == t.jobs.end() ? QImage() : it->second.img;
}
} // namespace

CWPic::CWPic(CWTile *tile_, QWidget *parent) : QWidget(parent), tile(tile_)
{
	setAttribute(Qt::WA_OpaquePaintEvent);
}

void CWPic::resizeEvent(QResizeEvent *event)
{
	QWidget::resizeEvent(event);
	qreal dpr = devicePixelRatioF();
	ThumbSize(tile, (int)(width() * dpr), (int)(height() * dpr));
}

void CWPic::paintEvent(QPaintEvent *)
{
	QPainter p(this);
	p.fillRect(rect(), Qt::black);
	QImage img = ThumbImage(tile);
	if (img.isNull())
		return;
	p.setRenderHint(QPainter::SmoothPixmapTransform);
	QSize s = img.size().scaled(size(), Qt::KeepAspectRatio);
	p.drawImage(QRect((width() - s.width()) / 2, (height() - s.height()) / 2, s.width(), s.height()), img);
}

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

	display = new CWPic(this, this);
	display->setMinimumSize(60, 34);
	display->setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Expanding);
	lay->addWidget(display, 1);

	label = new QLabel(this);
	label->setFixedHeight(18);
	label->setStyleSheet("QLabel{color:#e8e8ea;font-weight:600;font-size:12px;padding:0 3px;background:transparent;}");
	lay->addWidget(label);

	display->installEventFilter(this);
	label->installEventFilter(this);

	ThumbAdd(this, source);

	// keep cameras and videos running while their picture is shown here
	obs_source_inc_showing(source);
	SetState(false, false);
}

CWTile::~CWTile()
{
	ThumbRemove(this);
	OBSSourceAutoRelease src = obs_weak_source_get_source(weak);
	if (src)
		obs_source_dec_showing(src);
}

QImage CWTile::Picture()
{
	return ThumbImage(this);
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
	label->setText(tag + prefix + title.toHtmlEscaped());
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

static const char *BTN_CSS = "QPushButton{font-size:12px;color:#c8c8cc;border:1px solid #5d4448;border-radius:5px;background:#3a1d23;"
			     "padding:0 6px;}QPushButton:hover{border-color:#c87a4a;color:#fff;}QPushButton:disabled{color:#666;}";

CWSceneStrip::CWSceneStrip(QWidget *parent) : QFrame(parent)
{
	setObjectName("cwSceneStrip");
	setStyleSheet("QFrame#cwSceneStrip{background:transparent;border:0;}");
	area = new QWidget(this);
	addButton = new QPushButton(QStringLiteral("+ Add a scene"), this);
	addButton->setStyleSheet("QPushButton{font-size:13px;color:#8a8f99;border:2px dashed #5d4448;border-radius:6px;"
				 "background:transparent;}QPushButton:hover{color:#e0a27a;border-color:#c87a4a;}");
	upButton = new QPushButton(QString::fromUtf8("\xE2\x96\xB2"), this);
	downButton = new QPushButton(QString::fromUtf8("\xE2\x96\xBC"), this);
	moreLabel = new QLabel(this);
	moreLabel->setStyleSheet("QLabel{color:#f0c2a0;font-size:12px;background:transparent;}");
	for (QPushButton *b : {upButton, downButton})
		b->setStyleSheet(BTN_CSS);
	connect(upButton, &QPushButton::clicked, this, [this]() { offset = std::max(0, offset - 1); Relayout(); });
	connect(downButton, &QPushButton::clicked, this, [this]() { offset++; Relayout(); });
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
	if (cameras)
		cameras->Refresh();
}

void CWSceneStrip::resizeEvent(QResizeEvent *event)
{
	QFrame::resizeEvent(event);
	Relayout();
}

// one column of same-size pictures; scenes that do not fit use free spaces in the camera row, then the column scrolls
void CWSceneStrip::Relayout()
{
	const int m = 4, gap = 6, labelH = 26, addH = 30, navH = 22;
	int W = std::max(80, width() - 2 * m);
	int tileH = W * 9 / 16 + labelH;
	int n = (int)tiles.size();
	int avail = height() - 2 * m - addH - gap;
	int capacity = std::max(1, (avail + gap) / (tileH + gap));
	bool needNav = n > capacity;

	// scenes after the first column-full go to free camera spaces (the last ones first in line)
	std::vector<CWTile *> column(tiles.begin(), tiles.end());
	std::vector<obs_source_t *> extra;
	if (cameras && n > capacity) {
		int free = cameras->FreeSlots();
		int give = std::min(free, n - capacity);
		for (int i = n - give; i < n; i++) {
			OBSSourceAutoRelease s = obs_weak_source_get_source(tiles[(size_t)i]->weak);
			if (s)
				extra.push_back(s.Get());
		}
		column.resize((size_t)(n - give));
		needNav = (int)column.size() > capacity;
	}
	if (cameras)
		cameras->SetExtraScenes(extra);

	if (needNav) {
		avail -= navH + gap;
		capacity = std::max(1, (avail + gap) / (tileH + gap));
	}
	int maxOffset = std::max(0, (int)column.size() - capacity);
	offset = std::clamp(offset, 0, maxOffset);

	int top = m;
	upButton->setVisible(needNav);
	downButton->setVisible(needNav);
	moreLabel->setVisible(needNav);
	if (needNav) {
		upButton->setGeometry(m, top, 34, navH);
		downButton->setGeometry(m + 38, top, 34, navH);
		int hidden = (int)column.size() - capacity;
		moreLabel->setText(QString::number(hidden) + (hidden == 1 ? " more scene" : " more scenes"));
		moreLabel->setGeometry(m + 80, top, W - 80, navH);
		upButton->setEnabled(offset > 0);
		downButton->setEnabled(offset < maxOffset);
		top += navH + gap;
	}
	area->setGeometry(m, top, W, height() - top);
	for (CWTile *t : tiles)
		t->hide();
	int y = 0;
	for (int i = offset; i < (int)column.size() && i < offset + capacity; i++) {
		column[(size_t)i]->setGeometry(0, y, W, tileH);
		column[(size_t)i]->show();
		y += tileH + gap;
	}
	addButton->setGeometry(m, top + y, W, addH);
}

void CWSceneStrip::SceneClicked(obs_source_t *s)
{
	if (obs_frontend_preview_program_mode_active())
		obs_frontend_set_current_preview_scene(s);
	else
		obs_frontend_set_current_scene(s);
}

void CWSceneStrip::SceneDoubleClicked(obs_source_t *s)
{
	obs_frontend_set_current_scene(s);
}

void CWSceneStrip::OnClicked(CWTile *tile)
{
	OBSSourceAutoRelease s = obs_weak_source_get_source(tile->weak);
	if (s)
		SceneClicked(s);
}

void CWSceneStrip::OnDoubleClicked(CWTile *tile)
{
	OBSSourceAutoRelease s = obs_weak_source_get_source(tile->weak);
	if (s)
		SceneDoubleClicked(s);
}

void CWSceneStrip::OnMenu(CWTile *tile)
{
	OBSSourceAutoRelease s = obs_weak_source_get_source(tile->weak);
	if (s)
		SceneMenu(this, s);
}

void CWSceneStrip::SceneMenu(QWidget *parent, obs_source_t *s)
{
	QObject *main = static_cast<QObject *>(obs_frontend_get_main_window());
	bool studio = obs_frontend_preview_program_mode_active();
	if (studio)
		obs_frontend_set_current_preview_scene(s);

	QMenu menu(parent);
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
		QString nn = QInputDialog::getText(parent, QStringLiteral("Rename scene"), QStringLiteral("New name:"),
						   QLineEdit::Normal, cur, &ok)
				     .trimmed();
		if (ok && !nn.isEmpty() && nn != cur) {
			OBSSourceAutoRelease existing = obs_get_source_by_name(nn.toUtf8().constData());
			if (existing)
				QMessageBox::warning(parent, QStringLiteral("Rename scene"),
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

	prevButton = new QPushButton(QString::fromUtf8("\xE2\x97\x80"), this);
	nextButton = new QPushButton(QString::fromUtf8("\xE2\x96\xB6"), this);
	for (QPushButton *b : {prevButton, nextButton, selfSettings})
		b->setStyleSheet(BTN_CSS);
	connect(prevButton, &QPushButton::clicked, this, [this]() { page = std::max(0, page - 1); Relayout(); });
	connect(nextButton, &QPushButton::clicked, this, [this]() { page++; Relayout(); });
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
	for (CWTile *t : sceneTiles)
		delete t;
	sceneTiles.clear();
}

int CWCameraStrip::FreeSlots() const
{
	return std::max(0, SLOTS - cameraCount);
}

void CWCameraStrip::SetExtraScenes(const std::vector<obs_source_t *> &scenes)
{
	bool same = scenes.size() == sceneTiles.size();
	for (size_t i = 0; same && i < scenes.size(); i++) {
		OBSSourceAutoRelease s = obs_weak_source_get_source(sceneTiles[i]->weak);
		same = s.Get() == scenes[i];
	}
	if (same)
		return;
	for (CWTile *t : sceneTiles)
		delete t;
	sceneTiles.clear();
	for (obs_source_t *sc : scenes) {
		auto *tile = new CWTile(sc, QString(), area);
		tile->prefix = QStringLiteral("<span style='color:#f0c2a0'>SCENE</span> &middot; ");
		tile->SetTitle(QString::fromUtf8(obs_source_get_name(sc)));
		connect(tile, &CWTile::Clicked, this, [](CWTile *x) {
			OBSSourceAutoRelease s = obs_weak_source_get_source(x->weak);
			if (s)
				CWSceneStrip::SceneClicked(s);
		});
		connect(tile, &CWTile::DoubleClicked, this, [](CWTile *x) {
			OBSSourceAutoRelease s = obs_weak_source_get_source(x->weak);
			if (s)
				CWSceneStrip::SceneDoubleClicked(s);
		});
		connect(tile, &CWTile::MenuRequested, this, [this](CWTile *x) {
			OBSSourceAutoRelease s = obs_weak_source_get_source(x->weak);
			if (s)
				CWSceneStrip::SceneMenu(this, s);
		});
		sceneTiles.push_back(tile);
	}
	Relayout();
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

// every camera in every scene, each once
static std::vector<obs_source_t *> AllCameras()
{
	std::vector<obs_source_t *> out;
	struct obs_frontend_source_list scenes = {};
	obs_frontend_get_scenes(&scenes);
	for (size_t i = 0; i < scenes.sources.num; i++)
		for (const CamItem &c : CameraItems(scenes.sources.array[i]))
			if (std::find(out.begin(), out.end(), c.source) == out.end())
				out.push_back(c.source);
	obs_frontend_source_list_free(&scenes);
	return out;
}

static OBSSource SceneWithCamera(obs_source_t *camera)
{
	OBSSource found;
	struct obs_frontend_source_list scenes = {};
	obs_frontend_get_scenes(&scenes);
	for (size_t i = 0; i < scenes.sources.num && !found; i++)
		for (const CamItem &c : CameraItems(scenes.sources.array[i]))
			if (c.source == camera) {
				found = scenes.sources.array[i];
				break;
			}
	obs_frontend_source_list_free(&scenes);
	return found;
}

void CWCameraStrip::Refresh()
{
	OBSSource scene = ActiveScene();
	std::vector<obs_source_t *> all = AllCameras();
	std::vector<CamItem> active = scene ? CameraItems(scene) : std::vector<CamItem>();
	std::vector<CamItem> cams;
	for (obs_source_t *src : all)
		cams.push_back({nullptr, src});
	title->setText(QString::fromUtf8("CAMERAS (all scenes) \xE2\x80\x94 click: ready \xC2\xB7 double-click: live"));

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
	if (cameraCount != (int)tiles.size() && scenesRef)
		QMetaObject::invokeMethod(scenesRef, "Rebuild", Qt::QueuedConnection);
	cameraCount = (int)tiles.size();
	empty->setVisible(tiles.empty() && sceneTiles.empty());

	if (!liveCamera)
		RecordLive();
	OBSSourceAutoRelease live = obs_weak_source_get_source(liveCamera);
	bool studio = obs_frontend_preview_program_mode_active();
	for (size_t i = 0; i < tiles.size() && i < cams.size(); i++) {
		bool isLive = live && cams[i].source == live.Get();
		bool inActive = false;
		for (const CamItem &c : active)
			if (c.source == cams[i].source && obs_sceneitem_visible(c.item))
				inActive = true;
		tiles[i]->SetState(isLive, studio && inActive && !isLive);
	}
	OBSSourceAutoRelease program = obs_frontend_get_current_scene();
	OBSSourceAutoRelease preview = studio ? obs_frontend_get_current_preview_scene() : nullptr;
	QString programName = program ? QString::fromUtf8(obs_source_get_name(program)) : QString();
	for (CWTile *t : sceneTiles) {
		OBSSourceAutoRelease s = obs_weak_source_get_source(t->weak);
		bool isLive = s && t->name == programName;
		t->SetState(isLive, studio && s && s.Get() == preview.Get() && !isLive);
	}
}

void CWCameraStrip::resizeEvent(QResizeEvent *event)
{
	QFrame::resizeEvent(event);
	Relayout();
}

// always 5 same-size spaces: cameras first, then any extra scenes; more cameras page with the arrows
void CWCameraStrip::Relayout()
{
	const int m = 8, headH = 26, gap = 8, labelH = 26;
	int W = std::max(100, width() - 2 * m);
	bool paging = (int)tiles.size() > SLOTS;
	int navW = paging ? 70 : 0;
	title->setGeometry(m, 4, std::max(60, W - 340 - navW), headH - 4);
	if (paging) {
		prevButton->setGeometry(m + W - 330 - navW, 3, 32, headH - 6);
		nextButton->setGeometry(m + W - 330 - navW + 36, 3, 32, headH - 6);
	}
	prevButton->setVisible(paging);
	nextButton->setVisible(paging);
	selfSettings->setGeometry(m + W - 150, 3, 150, headH - 4);
	selfButton->setGeometry(m + W - 150 - 6 - 160, 3, 160, headH - 4);

	int tileW = (W - gap * (SLOTS - 1)) / SLOTS;
	// small screen: smaller camera pictures (same shape), so the mixer and CW Scripture get the room
	const double fit = CWFitScale(this);
	if (fit < 1.0)
		tileW = std::max(60, (int)(tileW * fit));
	const int x0 = std::max(0, (W - (SLOTS * tileW + gap * (SLOTS - 1))) / 2);
	int tileH = tileW * 9 / 16 + labelH;
	area->setGeometry(m, headH + 4, W, tileH);
	empty->setGeometry(0, 0, area->width(), 40);
	int fixedH = headH + 4 + tileH + m;
	if (minimumHeight() != fixedH || maximumHeight() != fixedH)
		setFixedHeight(fixedH);

	int pages = paging ? ((int)tiles.size() + SLOTS - 1) / SLOTS : 1;
	page = std::clamp(page, 0, pages - 1);
	prevButton->setEnabled(page > 0);
	nextButton->setEnabled(page < pages - 1);
	std::vector<CWTile *> show;
	for (int i = page * SLOTS; i < (int)tiles.size() && (int)show.size() < SLOTS; i++)
		show.push_back(tiles[(size_t)i]);
	for (CWTile *t : sceneTiles)
		if ((int)show.size() < SLOTS)
			show.push_back(t);
	for (CWTile *t : tiles)
		t->hide();
	for (CWTile *t : sceneTiles)
		t->hide();
	for (size_t i = 0; i < show.size(); i++) {
		show[i]->setGeometry(x0 + (int)i * (tileW + gap), 0, tileW, tileH);
		show[i]->show();
	}
}

void CWCameraStrip::ShowCamera(obs_source_t *camera, bool goLive)
{
	OBSSource scene = ActiveScene();
	if (!camera)
		return;
	bool studio = obs_frontend_preview_program_mode_active();
	bool here = false;
	if (scene)
		for (const CamItem &c : CameraItems(scene))
			here = here || c.source == camera;
	if (!here) {
		// the camera is in another scene: get that scene ready (or live) with this camera
		scene = SceneWithCamera(camera);
		if (!scene)
			return;
		if (studio)
			obs_frontend_set_current_preview_scene(scene);
		else
			obs_frontend_set_current_scene(scene);
	}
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
