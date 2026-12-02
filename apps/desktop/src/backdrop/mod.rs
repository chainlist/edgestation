//! What is behind Ambient, for its liquid glass. A page cannot see the desktop behind its window,
//! so CSS has nothing to blur there. The Ambient page draws the glass itself with WebGL
//! (`lib/glass/` of the UI), from pictures of the screen behind its window that this module sends.
//! The system leaves Ambient out of these pictures, so the glass never shows itself. Settings >
//! Ambient > Settings picks the glass. Only Windows has Ambient, so the other sides do nothing.
//!
//! A picture is its width and height (u32, little-endian), then its BGRA pixels, top row first,
//! at half a pixel for each CSS pixel. The glass blurs it anyway. The capture reads the screen
//! only when something changed behind the part of Ambient that shows.

#[cfg_attr(windows, path = "windows/mod.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
mod native;

use tauri::ipc::Channel;
use tauri::{Runtime, Window};

/// Starts to send the pictures of what is behind the calling window (Ambient) to `channel`. After
/// a reload, the page calls it again: the new channel replaces the one before, and gets the last
/// picture at once.
#[tauri::command]
pub fn ambient_backdrop<R: Runtime>(window: Window<R>, channel: Channel) -> Result<(), String> {
    native::start(&window, channel)
}

/// Stops the pictures. Ambient then shows again in screenshots and screen sharing.
#[tauri::command]
pub fn ambient_backdrop_stop<R: Runtime>(window: Window<R>) -> Result<(), String> {
    native::stop(&window)
}

/// Keeps the part of Ambient that shows, in physical pixels of its window. `ambient_clip` calls
/// this. The capture reads the screen when something changed behind that part only.
pub fn set_shown(left: i32, top: i32, right: i32, bottom: i32) {
    native::set_shown(left, top, right, bottom);
}
