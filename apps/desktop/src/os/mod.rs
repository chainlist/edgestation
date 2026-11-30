//! The system code that several features share, one folder per platform. The code of a single
//! feature stays with that feature (see Platforms in ARCHITECTURE.md).

#[cfg(target_os = "linux")]
pub mod linux;
#[cfg(target_os = "macos")]
pub mod macos;
#[cfg(windows)]
pub mod windows;

/// Sets up the platform before Tauri starts. GTK reads its settings when it starts.
#[cfg(target_os = "linux")]
pub use linux::prepare;
#[cfg(target_os = "macos")]
pub use macos::prepare;
#[cfg(windows)]
pub use windows::prepare;

/// Linux opens links and folders with GIO, so the app that opens them does not get the
/// enviroment of an AppImage (see `linux/launch.rs`).
#[cfg(target_os = "linux")]
pub use linux::launch::{open_dir, open_link};

/// Opens web link `url` in the default browser.
#[cfg(not(target_os = "linux"))]
pub fn open_link<R: tauri::Runtime>(app: &tauri::AppHandle<R>, url: &str) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

/// Opens folder `dir` in the file manager.
#[cfg(not(target_os = "linux"))]
pub fn open_dir<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    dir: &std::path::Path,
) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener().open_path(dir.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())
}
