//! The Windows side.

use tauri::{PhysicalPosition, Runtime, WebviewWindow, Window};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::Graphics::Dwm::{
    DWM_BB_BLURREGION, DWM_BB_ENABLE, DWM_BLURBEHIND, DWMWA_TRANSITIONS_FORCEDISABLED,
    DwmEnableBlurBehindWindow, DwmSetWindowAttribute,
};
use windows::Win32::Graphics::Gdi::{
    BLACK_BRUSH, CreateRectRgn, DeleteObject, FillRect, GetStockObject, HBRUSH, HDC, RDW_ERASE,
    RDW_ERASENOW, RDW_INVALIDATE, RDW_NOCHILDREN, RedrawWindow, SetWindowRgn,
};
use windows::Win32::UI::Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass};
use windows::Win32::UI::WindowsAndMessaging::{
    GWL_STYLE, GetClientRect, GetWindowLongW, STYLESTRUCT, SW_HIDE, SW_SHOWNOACTIVATE,
    SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SetWindowLongW,
    SetWindowPos, ShowWindow, WINDOW_STYLE, WM_ERASEBKGND, WM_NCACTIVATE, WM_NCDESTROY,
    WM_STYLECHANGING, WS_CAPTION, WS_THICKFRAME,
};
use windows::core::BOOL;

pub fn set_visible<R: Runtime>(window: &Window<R>, visible: bool) -> tauri::Result<()> {
    let hwnd = window.hwnd()?;
    // SAFETY: a plain call on a window of this app.
    let _ = unsafe { ShowWindow(hwnd, if visible { SW_SHOWNOACTIVATE } else { SW_HIDE }) };
    Ok(())
}

/// Lets the desktop show where the page draws nothing, as tao does for a `transparent` window.
/// The window still gets the touches there. A blur region that is empty keeps the transparency
/// and blurs nothing.
pub fn see_through<R: Runtime>(window: &Window<R>, on: bool) -> tauri::Result<()> {
    let hwnd = window.hwnd()?;
    // SAFETY: plain calls on a window of this app. The region is freed after the call.
    unsafe {
        let region = CreateRectRgn(0, 0, -1, -1);
        let behind = DWM_BLURBEHIND {
            dwFlags: DWM_BB_ENABLE | DWM_BB_BLURREGION,
            fEnable: on.into(),
            hRgnBlur: region,
            fTransitionOnMaximized: false.into(),
        };
        let _ = DwmEnableBlurBehindWindow(hwnd, &behind);
        let _ = DeleteObject(region.into());
    }
    Ok(())
}

/// The first time a new window shows, Windows fades it in for about 0.15 s. This turns the fade off,
/// so the window shows at once.
pub fn no_fade_in<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    let hwnd = window.hwnd()?;
    let off = BOOL::from(true);
    // SAFETY: a plain call on a window of this app, with a value that lives during the call.
    let _ = unsafe {
        DwmSetWindowAttribute(
            hwnd,
            DWMWA_TRANSITIONS_FORCEDISABLED,
            std::ptr::from_ref(&off).cast(),
            size_of::<BOOL>() as u32,
        )
    };
    Ok(())
}

/// Windows draws only the rectangle, in pixels of the window, and the clicks outside it go to the
/// windows below.
pub fn clip<R: Runtime>(
    window: &Window<R>,
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
) -> tauri::Result<()> {
    let hwnd = window.hwnd()?;
    keep_frameless(hwnd);
    // SAFETY: plain calls on a window of this app. The window owns the region after a successful
    // call, so only a failed call frees it.
    unsafe {
        let region = CreateRectRgn(left, top, right, bottom);
        if SetWindowRgn(hwnd, Some(region), true) == 0 {
            let _ = DeleteObject(region.into());
        }
        // Erase what Windows may have painted on the window itself (see `frameless`).
        let _ = RedrawWindow(
            Some(hwnd),
            None,
            None,
            RDW_INVALIDATE | RDW_ERASE | RDW_ERASENOW | RDW_NOCHILDREN,
        );
    }
    Ok(())
}

/// The id of the `frameless` subclass.
const FRAMELESS: usize = 1;

/// tao keeps a hidden title bar (`WS_CAPTION`) on a window without decorations, and sets the
/// whole style again, title bar included, each time one of its own window flags changes. DWM
/// draws no frame for a window with a region, so Windows itself then paints that title bar, in
/// the old style, onto the window, when the window becomes active or a Windows setting changes.
/// The page covers it where it draws, but liquid glass leaves most of the window clear. This
/// removes the title bar, and the `frameless` subclass keeps it from coming back. The subclass
/// must be set from the thread of the window, as the commands that clip do. Setting it again only
/// updates it.
fn keep_frameless(hwnd: HWND) {
    // SAFETY: plain calls on a window of this app, from its thread.
    unsafe {
        let _ = SetWindowSubclass(hwnd, Some(frameless), FRAMELESS, 0);
        let style = WINDOW_STYLE(GetWindowLongW(hwnd, GWL_STYLE) as u32);
        if style & WS_CAPTION == WS_CAPTION {
            SetWindowLongW(hwnd, GWL_STYLE, (style & !WS_CAPTION).0 as i32);
            // Windows reads the new frame only after this call.
            let _ = SetWindowPos(
                hwnd,
                None,
                0,
                0,
                0,
                0,
                SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
            );
        }
    }
}

/// Takes the title bar and the sizing frame out of each new style of the window, and asks Windows
/// not to paint a frame when the window turns active or inactive (an `lparam` of -1). Windows
/// paints with GDI on the window itself, under the page. GDI leaves the alpha at 0, so on a clear
/// window its black is clear and its light colors add light. Nothing erases the window, as it has
/// no background brush, so a paint stays until the window is erased in black.
unsafe extern "system" fn frameless(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _id: usize,
    _data: usize,
) -> LRESULT {
    // SAFETY: Windows sends these messages with the parameters that the cases read.
    unsafe {
        match message {
            WM_STYLECHANGING if wparam.0 as i32 == GWL_STYLE.0 => {
                let change = &mut *(lparam.0 as *mut STYLESTRUCT);
                change.styleNew &= !(WS_CAPTION | WS_THICKFRAME).0;
            }
            WM_NCACTIVATE => return DefSubclassProc(hwnd, message, wparam, LPARAM(-1)),
            WM_ERASEBKGND => {
                let mut client = RECT::default();
                if GetClientRect(hwnd, &mut client).is_ok() {
                    let black = HBRUSH(GetStockObject(BLACK_BRUSH).0);
                    FillRect(HDC(wparam.0 as *mut _), &client, black);
                    return LRESULT(1);
                }
            }
            WM_NCDESTROY => {
                let _ = RemoveWindowSubclass(hwnd, Some(frameless), FRAMELESS);
            }
            _ => {}
        }
        DefSubclassProc(hwnd, message, wparam, lparam)
    }
}

/// Full screen applies to the monitor that holds the window, so the window moves there
/// first.
pub fn fullscreen_on<R: Runtime>(window: &Window<R>, x: i32, y: i32) -> tauri::Result<()> {
    window.set_fullscreen(false)?;
    window.set_position(PhysicalPosition::new(x, y))?;
    window.set_fullscreen(true)
}

/// Windows keeps the place that the app asks for a window that does not show yet, so it never
/// places a window again.
pub fn place_again_on_map<R: Runtime>(
    _window: &WebviewWindow<R>,
    _place: impl Fn() + Send + 'static,
) -> tauri::Result<()> {
    Ok(())
}
