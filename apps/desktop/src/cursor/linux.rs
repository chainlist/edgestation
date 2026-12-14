//! The Linux side, on X11. The X server keeps a history of the pointer places, about 256 on
//! Xorg. The touch moves the pointer in one jump, so the place before the jump is where the
//! mouse left it. XWayland can not move the pointer off its own windows, so there the history
//! is no help.

use tauri::PhysicalPosition;
use x11rb::protocol::xproto::ConnectionExt as _;

use crate::os::linux::x11::kept;

/// The place of the pointer just before it came to `now`, in pixels of the screen.
pub fn came_from(now: PhysicalPosition<f64>) -> Option<PhysicalPosition<f64>> {
    let x11 = kept()?;
    // Time 1 is the oldest time. Time 0 means "now", which would give nothing.
    let cookie = x11.conn.get_motion_events(x11.root, 1u32, x11rb::CURRENT_TIME).ok()?;
    let history = cookie.reply().ok()?.events;
    // The oldest place comes first.
    let [.., before, last] = history.as_slice() else { return None };
    let close = |a: i16, b: f64| (f64::from(a) - b).abs() <= 1.0;
    (close(last.x, now.x) && close(last.y, now.y))
        .then(|| PhysicalPosition::new(f64::from(before.x), f64::from(before.y)))
}
