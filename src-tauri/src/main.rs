// TPN Media Studio for Windows: a window that opens the live app, so it always has the newest version.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{WebviewUrl, WebviewWindowBuilder};

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let url = "https://tpn-media.pages.dev/#home".parse().expect("app address");
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title("TPN Media Studio")
                .inner_size(1440.0, 900.0)
                .min_inner_size(900.0, 600.0)
                .maximized(true)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running TPN Media Studio");
}
