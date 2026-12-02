//! Ambient: a notch on the top edge of the main screen, or a pill a little below it, black or of
//! liquid glass. It shows the time, and it opens to show the time and the media.
//! Settings > Ambient > Display turns it on, and it is off by default.
//!
//! The window has room for open Ambient, and for the gap of the pill and the shadow of the glass,
//! and stays on top. Like the Edge, it never takes the focus. A region clips it to the shape, so
//! the clicks around Ambient go to the windows below. Liquid glass gets the picture behind the
//! window from `backdrop`.

use tauri::{
    AppHandle, LogicalSize, Manager, PhysicalPosition, Runtime, WebviewUrl, WebviewWindowBuilder,
    Window,
};
use tauri_plugin_store::StoreExt;

use super::{native, set_visible};
use crate::backdrop;

const LABEL: &str = "ambient";
/// The key in `settings.json`. Settings reads it as `ambientOn`.
const KEY: &str = "ambient";
/// The size of the window in logical pixels: open Ambient and its curves (600 x 170), and the room
/// that liquid glass needs for its gap and its shadow around them (`AMBIENT` of
/// `layout/ambient.ts`).
const SIZE: LogicalSize<f64> = LogicalSize::new(640.0, 210.0);

/// Creates Ambient at launch if the user turned it on.
pub fn open_if_on<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let on = app
        .store("settings.json")
        .ok()
        .and_then(|store| store.get(KEY))
        .and_then(|on| on.as_bool())
        .unwrap_or(false);
    if on { open(app) } else { Ok(()) }
}

/// Turns Ambient on or off and saves the choice. Off destroys the window, so it uses no memory.
// This command is async because a window created on the main thread makes a deadlock.
#[tauri::command]
pub async fn ambient_switch<R: Runtime>(app: AppHandle<R>, on: bool) -> Result<(), String> {
    app.store("settings.json").map_err(|error| error.to_string())?.set(KEY, on);
    let done = match app.get_webview_window(LABEL) {
        None if on => open(&app),
        Some(window) if !on => window.destroy(),
        _ => Ok(()),
    };
    done.map_err(|error| error.to_string())
}

/// Shows or hides the calling window (Ambient) and leaves the focus where it is.
#[tauri::command]
pub fn ambient_visible<R: Runtime>(window: Window<R>, visible: bool) -> tauri::Result<()> {
    set_visible(&window, visible)
}

/// Clips the calling window (Ambient) to a rectangle in logical pixels. The window draws and
/// takes the pointer only there. Liquid glass reads the screen only behind that part.
#[tauri::command]
pub fn ambient_clip<R: Runtime>(
    window: Window<R>,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> tauri::Result<()> {
    let scale = window.scale_factor()?;
    let px = |value: f64| (value * scale).round() as i32;
    let (left, top, right, bottom) = (px(x), px(y), px(x + width), px(y + height));
    backdrop::set_shown(left, top, right, bottom);
    native::clip(&window, left, top, right, bottom)
}

/// Creates the hidden Ambient window at the top center of the main screen. The page shows it when
/// it is drawn and no app is full screen.
fn open<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let window = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("ambient".into()))
        .title("EdgeStation Ambient")
        .inner_size(SIZE.width, SIZE.height)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .focusable(false)
        .visible(false)
        .build()?;
    // The page is drawn before the window shows, so a fade in only makes Ambient late.
    native::no_fade_in(&window)?;
    if let Some(monitor) = window.primary_monitor()? {
        // Move to the monitor first and set the size there, because it can have an other scale.
        let at = *monitor.position();
        window.set_position(at)?;
        window.set_size(SIZE)?;
        let width = (SIZE.width * monitor.scale_factor()).round() as i32;
        let x = at.x + (monitor.size().width as i32 - width) / 2;
        window.set_position(PhysicalPosition::new(x, at.y))?;
    }
    Ok(())
}
