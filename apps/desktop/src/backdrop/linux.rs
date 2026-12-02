//! The Linux side. Ambient is for Windows only, and Settings does not offer it here.

use tauri::ipc::Channel;
use tauri::{Runtime, Window};

pub fn start<R: Runtime>(_window: &Window<R>, _channel: Channel) -> Result<(), String> {
    Err("Liquid glass is for Windows only".into())
}

pub fn stop<R: Runtime>(_window: &Window<R>) -> Result<(), String> {
    Ok(())
}

pub fn set_shown(_left: i32, _top: i32, _right: i32, _bottom: i32) {}
