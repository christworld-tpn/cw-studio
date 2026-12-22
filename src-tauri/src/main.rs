// CCW Studios Host for Windows: its own window (no browser around it) that opens the church app.
// The app keeps its files on the computer after the first start, so it opens fast, and always has the newest version.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

// bring the window back from the icon by the clock
fn show(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

// links that leave the app (PayPal, websites) open in the normal browser; a video made full screen fills the whole screen
const BRIDGE: &str = r#"
(function () {
  if (window.__cwDesk) return; window.__cwDesk = 1; window.CW_DESKTOP = 1; window.CW_DESK_V = 2;
  var T = function () { return window.__TAURI__; };
  var away = function (u) { try { var x = new URL(u, location.href); return x.origin !== location.origin; } catch (e) { return false; } };
  var out = function (u) { try { T().opener.openUrl(new URL(u, location.href).href); } catch (e) {} };
  var wo = window.open;
  window.open = function (u) { if (u && away(u)) { out(u); return null; } return wo.apply(window, arguments); };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null; if (!a) return;
    var h = a.getAttribute('href') || '';
    if (/^(mailto|tel):/i.test(h)) { e.preventDefault(); if (/^mailto:/i.test(h)) out(h); return; }
    if (away(a.href)) { e.preventDefault(); out(a.href); }
  }, true);
  document.addEventListener('fullscreenchange', function () { try { T().window.getCurrentWindow().setFullscreen(!!document.fullscreenElement); } catch (e) {} });
  document.addEventListener('keydown', function (e) { if (e.key === 'F11') { e.preventDefault(); try { var w = T().window.getCurrentWindow(); w.isFullscreen().then(function (f) { w.setFullscreen(!f); }); } catch (x) {} } });
})();
"#;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show(app);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            let url = "https://host.thepriestnation.org/#studio".parse().expect("app address");
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title("CCW Studios Host")
                .on_document_title_changed(|w, t| { if !t.trim().is_empty() { let _ = w.set_title(&t); } })
                .theme(Some(tauri::Theme::Dark))
                .inner_size(1360.0, 860.0)
                .min_inner_size(420.0, 600.0)
                .initialization_script(BRIDGE)
                .build()?;
            // closing the window only hides it, so uploads keep going; "Quit" by the clock really closes it
            let open = MenuItem::with_id(app, "open", "Open CCW Studios Host", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit CCW Studios Host", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("CCW Studios Host")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "open" => show(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                        show(tray.app_handle());
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|w, e| {
            if let WindowEvent::CloseRequested { api, .. } = e {
                api.prevent_close();
                let _ = w.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running CCW Studios Host");
}
