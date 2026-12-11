//! The Windows side. Windows keeps the last 64 places of the pointer. The touch moves the
//! pointer in one jump, so the place before the jump is where the mouse left it. Windows marks
//! no place as one from a touch, and the jump makes no mouse event that a hook could see.

use tauri::PhysicalPosition;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GMMP_USE_DISPLAY_POINTS, GetMouseMovePointsEx, MOUSEMOVEPOINT,
};

/// Windows gives each place as 16 bits. A place left of or above the main monitor wraps round.
fn coordinate(value: i32) -> f64 {
    f64::from(if value > 0x7FFF { value - 0x1_0000 } else { value })
}

/// The place of the pointer just before it came to `now`, in physical screen pixels.
pub fn came_from(now: PhysicalPosition<f64>) -> Option<PhysicalPosition<f64>> {
    let find =
        MOUSEMOVEPOINT { x: now.x as i32 & 0xFFFF, y: now.y as i32 & 0xFFFF, ..Default::default() };
    let mut found = [MOUSEMOVEPOINT::default(); 2];
    let size = size_of::<MOUSEMOVEPOINT>() as u32;
    // SAFETY: both pointers are valid during the call. The buffer length comes from the slice.
    let count = unsafe { GetMouseMovePointsEx(size, &find, &mut found, GMMP_USE_DISPLAY_POINTS) };
    let before = found[1];
    (count == 2).then(|| PhysicalPosition::new(coordinate(before.x), coordinate(before.y)))
}
