//! The macOS side. macOS keeps no history of the pointer that an app can read, so the host
//! cannot tell where a touch moved it from. A pointer on the Edge stays there.

use tauri::PhysicalPosition;

pub fn came_from(_now: PhysicalPosition<f64>) -> Option<PhysicalPosition<f64>> {
    None
}
