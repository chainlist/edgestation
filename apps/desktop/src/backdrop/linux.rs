use tauri::ipc::Channel;
use tauri::{Runtime, Window};

pub fn start<R: Runtime>(_window: &Window<R>, _channel: Channel, _ms: u64) -> Result<(), String> {
    Err("Liquid glass is for Windows only".into())
}

pub fn set_interval<R: Runtime>(_window: &Window<R>, _ms: u64) {}

pub fn stop<R: Runtime>(_window: &Window<R>) -> Result<(), String> {
    Ok(())
}

pub fn set_shown<R: Runtime>(
    _window: &Window<R>,
    _left: i32,
    _top: i32,
    _right: i32,
    _bottom: i32,
) {
}
