//! The Windows side. A low-level mouse hook sees every mouse move before it reaches a window.
//! Windows marks the moves that come from a pen or a touch with a signature in `dwExtraInfo`, so
//! the hook keeps only the place of the others. A touch that moves the pointer without a mouse
//! event does not change the place either.

use std::ffi::c_void;
use std::sync::Once;
use std::sync::atomic::{AtomicI64, Ordering};
use std::thread;
use std::time::Duration;

use tauri::{Runtime, Window};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, DispatchMessageW, GetCursorPos, GetMessageW, GetWindowRect, HC_ACTION, MSG,
    MSLLHOOKSTRUCT, SetCursorPos, SetWindowsHookExW, TranslateMessage, WH_MOUSE_LL, WM_MOUSEMOVE,
};

/// `dwExtraInfo & SIGNATURE_MASK == PEN_OR_TOUCH` for a mouse event that Windows made from a pen
/// or a touch (MI_WP_SIGNATURE in the Windows docs).
const SIGNATURE_MASK: usize = 0xFFFF_FF00;
const PEN_OR_TOUCH: usize = 0xFF51_5700;

/// No mouse move seen yet.
const NOWHERE: i64 = i64::MIN;

/// Where the real mouse last put the pointer, from `pack`.
static HOME: AtomicI64 = AtomicI64::new(NOWHERE);

/// Windows can still move the pointer for the touch a little after the finger lifts. Each try
/// puts it back again if it is on the Edge, so the last word is ours. Milliseconds from the
/// call.
const TRIES: [u64; 4] = [0, 40, 120, 300];

fn pack(point: POINT) -> i64 {
    (i64::from(point.x) << 32) | i64::from(point.y as u32)
}

fn unpack(value: i64) -> POINT {
    POINT { x: (value >> 32) as i32, y: value as i32 }
}

pub fn watch() {
    static STARTED: Once = Once::new();
    STARTED.call_once(|| {
        let spawned = thread::Builder::new().name("mouse-home".into()).spawn(|| {
            let mut now = POINT::default();
            // SAFETY: the out pointer is valid during the call.
            if unsafe { GetCursorPos(&mut now) }.is_ok() {
                HOME.store(pack(now), Ordering::Relaxed);
            }
            // SAFETY: a low-level hook needs no module, and this thread pumps its messages, which
            // Windows needs to call the hook. The hook stays until the app exits.
            if let Err(error) = unsafe { SetWindowsHookExW(WH_MOUSE_LL, Some(hook), None, 0) } {
                eprintln!("failed to watch the mouse: {error}");
                return;
            }
            let mut msg = MSG::default();
            // SAFETY: plain message loop of this thread.
            while unsafe { GetMessageW(&mut msg, None, 0, 0) }.as_bool() {
                unsafe {
                    let _ = TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            }
        });
        if let Err(error) = spawned {
            eprintln!("failed to start the mouse watch: {error}");
        }
    });
}

/// Keep this quick: every mouse move of the system waits for it.
unsafe extern "system" fn hook(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 && wparam.0 == WM_MOUSEMOVE as usize {
        // SAFETY: for HC_ACTION, `lparam` points to the event of a low-level mouse hook.
        let event = unsafe { &*(lparam.0 as *const MSLLHOOKSTRUCT) };
        if event.dwExtraInfo & SIGNATURE_MASK != PEN_OR_TOUCH {
            HOME.store(pack(event.pt), Ordering::Relaxed);
        }
    }
    // SAFETY: passes the event on unchanged.
    unsafe { CallNextHookEx(None, code, wparam, lparam) }
}

fn inside(rect: &RECT, point: POINT) -> bool {
    point.x >= rect.left && point.x < rect.right && point.y >= rect.top && point.y < rect.bottom
}

/// Puts the pointer at HOME if it is on `edge` and HOME is not.
fn put_back(edge: HWND) {
    let home = HOME.load(Ordering::Relaxed);
    if home == NOWHERE {
        return;
    }
    let home = unpack(home);
    let mut rect = RECT::default();
    let mut now = POINT::default();
    // SAFETY: out pointers valid during each call. A window that is gone gives an error.
    let known = unsafe { GetWindowRect(edge, &mut rect).is_ok() && GetCursorPos(&mut now).is_ok() };
    if known && inside(&rect, now) && !inside(&rect, home) {
        // SAFETY: plain call.
        let _ = unsafe { SetCursorPos(home.x, home.y) };
    }
}

pub fn give_back<R: Runtime>(own: &Window<R>) -> tauri::Result<()> {
    // HWND is not Send, so the thread gets the plain number.
    let edge = own.hwnd()?.0 as isize;
    thread::spawn(move || {
        let edge = HWND(edge as *mut c_void);
        let mut waited = 0;
        for at in TRIES {
            thread::sleep(Duration::from_millis(at - waited));
            waited = at;
            put_back(edge);
        }
    });
    Ok(())
}
