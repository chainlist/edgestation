//! A touch on the Edge moves the mouse pointer there on Windows, so after a tap on a widget the
//! pointer is no longer on the main monitor, and a game or the desktop then has it in the wrong
//! place. The host keeps where the real mouse last was. When a finger lifts from the Edge, the
//! page calls `cursor_return`, and the pointer goes back there. A pointer that the mouse itself
//! put on the Edge stays where it is.

#[cfg_attr(windows, path = "windows.rs")]
#[cfg_attr(not(windows), path = "other.rs")]
mod native;

use tauri::{Runtime, Webview};

/// Starts keeping the place of the real mouse. Call it once, at startup.
pub use native::watch;

/// Puts the pointer back where the mouse left it, if a touch moved it onto the window of the
/// calling page.
#[tauri::command]
pub fn cursor_return<R: Runtime>(webview: Webview<R>) -> tauri::Result<()> {
    native::give_back(&webview.window())
}
