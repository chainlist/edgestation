//! Windows reads the Apps folder of the shell, and Linux reads the desktop entries of the app
//! menu. The host reads them only when a widget asks.

/// `pub(crate)` for the Linux side of `process`, which names programs after their entry in the
/// app menu.
#[cfg_attr(windows, path = "windows.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
pub(crate) mod native;

use percent_encoding::percent_decode_str;
use serde::Serialize;
use tauri::http::{Request, Response, StatusCode, header};
use tauri::{Runtime, UriSchemeContext, UriSchemeResponder, Window};

use crate::blocking;

/// In pixels.
const ICON_SIZES: std::ops::RangeInclusive<u32> = 16..=256;

/// Draws a PNG from an app id or an executable path, and a size in pixels.
type Draw = fn(&str, u32) -> Option<Vec<u8>>;

#[derive(Serialize)]
pub struct App {
    /// On Windows, the AppUserModelID, or a path form a known folder for a program without one.
    /// On Linux, the id of the desktop entry, such as `firefox.desktop`.
    id: String,
    name: String,
}

#[tauri::command]
pub async fn apps_list() -> Result<Vec<App>, String> {
    blocking::run(list).await
}

/// Takes a `Window`, because Tauri refuses a `WebviewWindow` after a widget opens a child web
/// view (`api.webview`). Only Windows and KWin (KDE) take the screen hint.
#[tauri::command]
pub async fn apps_launch<R: Runtime>(window: Window<R>, id: String) -> Result<(), String> {
    let away = away_from(&window);
    blocking::run(move || launch(&id, away)).await
}

/// Serves `appicon://localhost/<size>/<id>` (`http://appicon.localhost/...` on Windows), and the
/// icons of executables at `appicon://localhost/file/<size>/<path>` for `api.audio`.
pub fn icon_protocol<R: Runtime>(
    _: UriSchemeContext<'_, R>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    let path = request.uri().path().to_owned();
    // To draw an icon, the shell reads the files of the app. Do it off the main thread.
    tauri::async_runtime::spawn_blocking(move || responder.respond(icon_response(&path)));
}

fn icon_response(path: &str) -> Response<Vec<u8>> {
    let path = path.trim_start_matches('/');
    let (draw, path): (Draw, _) = match path.strip_prefix("file/") {
        Some(path) => (executable_icon, path),
        None => (icon, path),
    };
    let png = path.split_once('/').and_then(|(size, id)| {
        let size = size.parse::<u32>().ok()?.clamp(*ICON_SIZES.start(), *ICON_SIZES.end());
        draw(&percent_decode_str(id).decode_utf8().ok()?, size)
    });
    let response = Response::builder().header(header::CACHE_CONTROL, "max-age=3600");
    match png {
        Some(png) => response.header(header::CONTENT_TYPE, "image/png").body(png),
        None => response.status(StatusCode::NOT_FOUND).body(Vec::new()),
    }
    .unwrap_or_default()
}

use native::{away_from, executable_icon, icon, launch, list};

#[cfg(test)]
mod tests {
    use tauri::http::StatusCode;

    use super::icon_response;

    #[test]
    fn answers_not_found_for_bad_paths() {
        for path in ["/big/x", "/48", "/"] {
            assert_eq!(icon_response(path).status(), StatusCode::NOT_FOUND, "{path}");
        }
    }
}
