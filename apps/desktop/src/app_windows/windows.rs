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
    let _ = unsafe { ShowWindow(hwnd, if visible { SW_SHOWNOACTIVATE } else { SW_HIDE }) };
    Ok(())
}

/// An empty blur region keeps the window transparent and blurs nothing.
pub fn see_through<R: Runtime>(window: &Window<R>, on: bool) -> tauri::Result<()> {
    let hwnd = window.hwnd()?;
    if on {
        keep_frameless(hwnd);
        erase(hwnd);
    }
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

pub fn no_fade_in<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    let hwnd = window.hwnd()?;
    let off = BOOL::from(true);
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

pub fn clip<R: Runtime>(
    window: &Window<R>,
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
) -> tauri::Result<()> {
    let hwnd = window.hwnd()?;
    keep_frameless(hwnd);
    // SAFETY: the window owns the region after a successful call, so only a failed call frees it.
    unsafe {
        let region = CreateRectRgn(left, top, right, bottom);
        if SetWindowRgn(hwnd, Some(region), true) == 0 {
            let _ = DeleteObject(region.into());
        }
    }
    erase(hwnd);
    Ok(())
}

fn erase(hwnd: HWND) {
    let _ = unsafe {
        RedrawWindow(
            Some(hwnd),
            None,
            None,
            RDW_INVALIDATE | RDW_ERASE | RDW_ERASENOW | RDW_NOCHILDREN,
        )
    };
}

const FRAMELESS: usize = 1;

/// tao keeps a hidden title bar on a window without decorations, and puts it back when its flags
/// change. Windows paints it on a window with a region, and the glass leaves it visible. Set the
/// subclass from the thread of the window.
fn keep_frameless(hwnd: HWND) {
    unsafe {
        let _ = SetWindowSubclass(hwnd, Some(frameless), FRAMELESS, 0);
        let style = WINDOW_STYLE(GetWindowLongW(hwnd, GWL_STYLE) as u32);
        if style & WS_CAPTION == WS_CAPTION {
            SetWindowLongW(hwnd, GWL_STYLE, (style & !WS_CAPTION).0 as i32);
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

/// GDI paints with an alpha of 0, so on a clear window its black does not show and its light colors
/// add light. Nothing else erases the window, so `erase` fills it with black.
unsafe extern "system" fn frameless(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _id: usize,
    _data: usize,
) -> LRESULT {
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

pub fn fullscreen_on<R: Runtime>(window: &Window<R>, x: i32, y: i32) -> tauri::Result<()> {
    window.set_fullscreen(false)?;
    window.set_position(PhysicalPosition::new(x, y))?;
    window.set_fullscreen(true)
}

/// Windows keeps the place that the app asks for a hidden window, so there is nothing to do.
pub fn place_again_on_map<R: Runtime>(
    _window: &WebviewWindow<R>,
    _place: impl Fn() + Send + 'static,
) -> tauri::Result<()> {
    Ok(())
}
