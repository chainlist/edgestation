//! Pictures of the screen behind a window, for the glass that the page draws with WebGL. The system
//! leaves the window out of them. A picture is its width and height (u32, little-endian), then its
//! BGRA pixels, top row first, at half a pixel for each CSS pixel.

#[cfg_attr(windows, path = "windows/mod.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
mod native;

use tauri::ipc::Channel;
use tauri::{Runtime, Window};

/// After a reload, the new channel replaces the old one and gets the last picture at once.
#[tauri::command]
pub fn glass_backdrop<R: Runtime>(
    window: Window<R>,
    channel: Channel,
    ms: u64,
) -> Result<(), String> {
    native::start(&window, channel, ms)
}

/// The time between two reads of the screen, from 16 to 1000 ms.
#[tauri::command]
pub fn glass_backdrop_interval<R: Runtime>(window: Window<R>, ms: u64) {
    native::set_interval(&window, ms);
}

#[tauri::command]
pub fn glass_backdrop_stop<R: Runtime>(window: Window<R>) -> Result<(), String> {
    native::stop(&window)
}

/// In physical pixels of the window.
pub fn set_shown<R: Runtime>(window: &Window<R>, left: i32, top: i32, right: i32, bottom: i32) {
    native::set_shown(window, left, top, right, bottom);
}
