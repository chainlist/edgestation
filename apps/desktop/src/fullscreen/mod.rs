//! Tells the Edge and Ambient when a window of another app is full screen. The Edge then pauses
//! its widgets, and Ambient hides. The system calls this code when the focused window changes.
//! It also calls it when the app in front moves, resizes, hides or closes a window. Nothing polls,
//! and nothing listens when no window watches. The windows of this app never count. A touch on
//! the Edge keeps the state of the app that was in front.

#[cfg_attr(windows, path = "windows.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
mod native;

use tauri::{AppHandle, Emitter, Webview};

use crate::changes::Listeners;

/// The event to the watching windows. It is `true` while another app is full screen, then
/// `false`.
const EVENT: &str = "fullscreen:changed";

static LISTENERS: Listeners = Listeners::new();

/// Starts or stops the watch of the calling window. A start sends the current state at once, also
/// when the watch already runs for an other window. The watch stops when no window watches.
#[tauri::command]
pub fn fullscreen_watch(app: AppHandle, webview: Webview, on: bool) -> Result<(), String> {
    LISTENERS.update(webview.label(), on, |_, after| {
        if on || !after { native::set(app, after) } else { Ok(()) }
    })
}

/// Removes the window `label` from the watch when the window closes.
pub fn leave(app: &AppHandle, label: &str) {
    LISTENERS.update(label, false, |before, after| {
        if before
            && !after
            && let Err(error) = native::set(app.clone(), false)
        {
            eprintln!("could not stop the full-screen watch: {error}");
        }
    });
}

/// Sends the state to the watching windows. Each side calls this only when the state changed, or
/// when a watch starts.
fn send(app: &AppHandle, fullscreen: bool) {
    if let Err(error) = app.emit(EVENT, fullscreen) {
        eprintln!("could not send the full-screen state: {error}");
    }
}
