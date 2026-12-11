//! On Windows and on X11 a touch on the Edge moves the mouse pointer there, so after a tap the
//! pointer is no longer on the main monitor. The page cannot tell the touch from a click. One
//! test gave the touch to the page as a mouse event, another as a touch, with the same app. So
//! the page calls `cursor_keep` on each `pointerdown` and `cursor_return` on each `pointerup`,
//! and the host tells a touch from a mouse click. Nothing must watch the mouse.

#[cfg_attr(windows, path = "windows.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
mod native;

use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::thread;
use std::time::Duration;

use tauri::{PhysicalPosition, Runtime, Webview, Window};

/// Where the mouse left the pointer before the touch, in physical screen pixels.
static HOME: Mutex<Option<PhysicalPosition<f64>>> = Mutex::new(None);

/// Counts the touches, so a lift does not forget the home of a newer touch.
static TOUCHES: AtomicU64 = AtomicU64::new(0);

/// Windows can move the pointer for the touch a litle after the finger lifts. Each try puts
/// it back again. Milliseconds from the lift.
const TRIES: [u64; 4] = [0, 40, 120, 300];

fn inside<R: Runtime>(window: &Window<R>, point: PhysicalPosition<f64>) -> bool {
    let (Ok(origin), Ok(size)) = (window.inner_position(), window.inner_size()) else {
        return false;
    };
    let (x, y) = (point.x - f64::from(origin.x), point.y - f64::from(origin.y));
    x >= 0.0 && y >= 0.0 && x < f64::from(size.width) && y < f64::from(size.height)
}

/// Keeps the place of the pointer before a touch on the window of the calling page. A pointer
/// that is still off the window did not move yet. A pointer on the window moved there by a
/// touch if the system can tell where it came from. Else the mouse put it there, or an earlier
/// touch that `cursor_return` did not fix yet.
#[tauri::command]
pub fn cursor_keep<R: Runtime>(webview: Webview<R>) {
    let window = webview.window();
    TOUCHES.fetch_add(1, Ordering::Relaxed);
    let Ok(now) = window.cursor_position() else { return };
    let home = if inside(&window, now) { native::came_from(now) } else { Some(now) };
    if let Some(home) = home.filter(|&home| !inside(&window, home)) {
        *HOME.lock().unwrap() = Some(home);
    }
}

/// Puts the pointer back at the place from `cursor_keep`, if a touch moved it onto the window
/// of the calling page.
#[tauri::command]
pub fn cursor_return<R: Runtime>(webview: Webview<R>) {
    let window = webview.window();
    let touch = TOUCHES.load(Ordering::Relaxed);
    thread::spawn(move || {
        let mut waited = 0;
        for at in TRIES {
            thread::sleep(Duration::from_millis(at - waited));
            waited = at;
            put_back(&window);
        }
        // A pointer that the mouse moves onto the Edge later must stay there.
        if TOUCHES.load(Ordering::Relaxed) == touch {
            HOME.lock().unwrap().take();
        }
    });
}

fn put_back<R: Runtime>(window: &Window<R>) {
    let Some(home) = *HOME.lock().unwrap() else { return };
    let (Ok(now), Ok(origin)) = (window.cursor_position(), window.inner_position()) else {
        return;
    };
    if inside(window, now) {
        // Tauri takes the place form the top left corner of the window.
        let to = PhysicalPosition::new(home.x - f64::from(origin.x), home.y - f64::from(origin.y));
        let _ = window.set_cursor_position(to);
    }
}
