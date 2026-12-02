pub mod ambient;
#[cfg_attr(windows, path = "windows.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
mod native;

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::window::Color;
use tauri::{AppHandle, Emitter, Manager, Runtime, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_store::StoreExt;

use crate::identify;

const SETTINGS: &str = "settings";
/// Sent to an open settings window with the path of the page to show (see `settings_open`).
const SETTINGS_NAVIGATE: &str = "settings:navigate";

/// Returns the page background for the saved theme. This is `--background` of layout.css.
/// A window shows its own color until its page is drawn, and that color is white by default.
/// After that, the page keeps it in step with the theme (`setWindowBackground`).
pub fn page_background<R: Runtime>(app: &AppHandle<R>) -> Color {
    let light = app
        .store("settings.json")
        .ok()
        .and_then(|store| store.get("theme"))
        .is_some_and(|theme| theme["mode"] == "light");
    if light { Color(255, 255, 255, 255) } else { Color(10, 10, 10, 255) }
}

/// Opens the settings, as `open_settings` does, and prints the error if that fails. The tray and
/// a second launch use this, because they have no caller to tell.
pub fn show_settings<R: Runtime>(app: &AppHandle<R>) {
    if let Err(error) = open_settings(app) {
        eprintln!("failed to open settings: {error}");
    }
}

/// Gives the focus to the settings window, and creates the window if necessary. When the user
/// closes it, Tauri destroys it, so it uses no memory. Only the Edge window stays for the whole
/// session.
pub fn open_settings<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    open_settings_at(app, None)
}

/// Opens the settings on the page at `path`, such as `/settings/ambient/display`, as
/// `open_settings` does. If the settings are open, their page goes there. The Edge calls it when
/// the user turns Ambient on from its introduction.
// This command is async because a window created on the main thread makes a deadlock.
#[tauri::command]
pub async fn settings_open<R: Runtime>(app: AppHandle<R>, path: String) -> Result<(), String> {
    let route = settings_route(&path)?;
    open_settings_at(&app, Some(route)).map_err(|error| error.to_string())
}

/// Returns `path` without its leading slash, or an error if it is not a page of the settings.
/// Only letters, digits, dashes and slashes pass, so the window loads nothing else.
fn settings_route(path: &str) -> Result<&str, String> {
    let route = path.strip_prefix('/').unwrap_or(path);
    let page = route.strip_prefix("settings/").filter(|page| {
        !page.is_empty()
            && !page.split('/').any(str::is_empty)
            && page.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '/')
    });
    match page {
        Some(_) => Ok(route),
        None => Err(format!("Not a settings page: {path}")),
    }
}

/// Opens the settings on `route` (a path without its leading slash), or on their first page.
fn open_settings_at<R: Runtime>(app: &AppHandle<R>, route: Option<&str>) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window(SETTINGS) {
        if let Some(route) = route {
            window.emit_to(SETTINGS, SETTINGS_NAVIGATE, format!("/{route}"))?;
        }
        window.unminimize()?;
        return window.set_focus();
    }
    // The page draws its own title bar (TitleBar.svelte), the same on Windows and Linux, so the
    // window has no frame. It can still resize from its edges, and on Windows it keeps its shadow
    // and round corners.
    let url = WebviewUrl::App(route.unwrap_or(SETTINGS).into());
    let window = WebviewWindowBuilder::new(app, SETTINGS, url)
        .title("EdgeStation Settings")
        .inner_size(1100.0, 720.0)
        .min_inner_size(760.0, 520.0)
        .decorations(false)
        .background_color(page_background(app))
        .visible(false)
        .build()?;
    // The page does not clean up when the window closes. The identify boxes that the Display
    // page made close here with the window.
    let handle = app.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Destroyed = event {
            let handle = handle.clone();
            // `identify::release` must not block the main thread.
            tauri::async_runtime::spawn_blocking(move || identify::release(&handle));
        }
    });
    // By default, Windows opens a new window next to the other window of the app, wich is on the
    // Edge. Move it to the main screen first, then center it there. Some Linux window managers
    // place a window only when it maps, so there it moves again then.
    if let Some(monitor) = window.primary_monitor()? {
        window.set_position(*monitor.position())?;
        window.center()?;
        let (moved, at) = (window.clone(), *monitor.position());
        place_again_on_map(&window, move || {
            let _ = moved.set_position(at);
            let _ = moved.center();
        })?;
    }
    window.show()?;
    window.set_focus()
}

/// True when the Hide or show shortcut hid the Edge. The app keeps this value here and does not
/// read it from Windows. The page shows the window when it loads, but Tauri queues `show` only
/// when the call returns. Right after, Windows can still report the window as hidden. A page
/// reload finds the value as it was.
static HIDDEN: AtomicBool = AtomicBool::new(false);

/// Shows or hides the calling window (the Edge) if `visible` is set. Returns true if the window
/// shows, as the shortcut left it.
#[tauri::command]
pub fn edge_visible<R: Runtime>(
    window: tauri::Window<R>,
    visible: Option<bool>,
) -> tauri::Result<bool> {
    if let Some(visible) = visible {
        set_visible(&window, visible)?;
        HIDDEN.store(!visible, Ordering::Relaxed);
    }
    Ok(!HIDDEN.load(Ordering::Relaxed))
}

/// Shows or hides `window` and leaves the focus where it is. On Windows, Tauri `show` activates
/// the window and takes the focus from the app in front, so the Windows side calls Windows
/// directly.
pub use native::set_visible;

/// Runs `place` again when `window` maps, for window managers that place a window themselves
/// then. Call it after placing a window that does not show yet.
pub use native::place_again_on_map;

/// Lets the desktop show through the calling window (the Edge) where its page draws nothing, or
/// stops that. The page must also clear the background color of the window. Only Windows does
/// this. The other systems ignore it.
#[tauri::command]
pub fn edge_see_through<R: Runtime>(window: tauri::Window<R>, on: bool) -> tauri::Result<()> {
    native::see_through(&window, on)
}

/// Puts the calling window (the Edge) full screen on the monitor at `x`, `y`, in pixels. On
/// Linux, the window also shows, because window managers ignore the position and the full screen
/// of a hidden window.
#[tauri::command]
pub fn edge_fullscreen<R: Runtime>(window: tauri::Window<R>, x: i32, y: i32) -> tauri::Result<()> {
    native::fullscreen_on(&window, x, y)
}

#[cfg(test)]
mod tests {
    use super::settings_route;

    #[test]
    fn keeps_settings_pages() {
        assert_eq!(settings_route("/settings/ambient/display"), Ok("settings/ambient/display"));
        assert_eq!(settings_route("settings/general"), Ok("settings/general"));
    }

    #[test]
    fn refuses_other_paths() {
        for path in [
            "",
            "/settings",
            "/settings/",
            "/edge",
            "/settings//general",
            "/settings/../edge",
            "/settings/general?x=1",
            "https://example.com/settings/general",
        ] {
            assert!(settings_route(path).is_err(), "{path}");
        }
    }
}
