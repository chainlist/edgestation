//! Linux and macOS do not move the pointer on a touch, so there is nothing to put back.

use tauri::{Runtime, Window};

pub fn watch() {}

pub fn give_back<R: Runtime>(_own: &Window<R>) -> tauri::Result<()> {
    Ok(())
}
