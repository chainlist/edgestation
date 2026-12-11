use tauri::{
    AppHandle, LogicalSize, Manager, PhysicalPosition, Runtime, WebviewUrl, WebviewWindowBuilder,
    Window,
};
use tauri_plugin_store::StoreExt;

use super::{native, set_visible};
use crate::backdrop;

const LABEL: &str = "ambient";
/// Settings reads this key as `ambientOn`.
const KEY: &str = "ambient";
/// Logical pixels: open Ambient (600 x 170) and room for the gap and shadow of the glass. Keep it
/// equal to `AMBIENT` in `layout/ambient.ts`.
const SIZE: LogicalSize<f64> = LogicalSize::new(640.0, 210.0);

pub fn open_if_on<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let on = app
        .store("settings.json")
        .ok()
        .and_then(|store| store.get(KEY))
        .and_then(|on| on.as_bool())
        .unwrap_or(false);
    if on { open(app) } else { Ok(()) }
}

// Async, because a window created on the main thread makes a deadlock.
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

#[tauri::command]
pub fn ambient_visible<R: Runtime>(window: Window<R>, visible: bool) -> tauri::Result<()> {
    set_visible(&window, visible)
}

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
    backdrop::set_shown(&window, left, top, right, bottom);
    native::clip(&window, left, top, right, bottom)
}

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
    native::no_fade_in(&window)?;
    if let Some(monitor) = window.primary_monitor()? {
        // Move to the monitor first, because it can have an other scale.
        let at = *monitor.position();
        window.set_position(at)?;
        window.set_size(SIZE)?;
        let width = (SIZE.width * monitor.scale_factor()).round() as i32;
        let x = at.x + (monitor.size().width as i32 - width) / 2;
        window.set_position(PhysicalPosition::new(x, at.y))?;
    }
    Ok(())
}
