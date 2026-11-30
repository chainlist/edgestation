//! Apps that the app starts get the environment of the session. An AppImage starts the app with
//! variables that point into the AppImage, such as its libraries in `LD_LIBRARY_PATH`. These
//! libraries come from an older system, so a program of the system can fail to start with them.

use std::path::Path;

use gtk::gio::prelude::*;
use gtk::gio::{self, AppLaunchContext};
use tauri::{AppHandle, Runtime};

/// Variables of the AppImage that name no path inside it. The runtime sets the first three,
/// AppRun sets `PYTHONDONTWRITEBYTECODE`, and the GTK hook sets `GTK_THEME`.
const APPIMAGE_ONLY: [&str; 5] =
    ["APPIMAGE", "ARGV0", "OWD", "PYTHONDONTWRITEBYTECODE", "GTK_THEME"];

/// A launch context that gives the apps it starts the environment of the session. Outside an
/// AppImage, the environment stays the same.
pub fn context() -> AppLaunchContext {
    let context = AppLaunchContext::new();
    let Some(appdir) = std::env::var_os("APPDIR") else { return context };
    let vars = std::env::vars_os()
        .filter_map(|(name, value)| Some((name.into_string().ok()?, value.into_string().ok()?)));
    for (name, value) in changes(vars, Path::new(&appdir)) {
        match value {
            Some(value) => context.setenv(name, value),
            None => context.unsetenv(name),
        }
    }
    context
}

/// Opens web link `url` in the default browser.
pub fn open_link<R: Runtime>(_app: &AppHandle<R>, url: &str) -> Result<(), String> {
    open(url)
}

/// Opens folder `dir` in the file manager.
pub fn open_dir<R: Runtime>(_app: &AppHandle<R>, dir: &Path) -> Result<(), String> {
    open(&gio::File::for_path(dir).uri())
}

/// Opens `uri` in its default app, as `xdg-open` does. The opener plugin runs `xdg-open` with the
/// environment of the AppImage, so Linux does not use it.
fn open(uri: &str) -> Result<(), String> {
    gio::AppInfo::launch_default_for_uri(uri, Some(&context())).map_err(|error| error.to_string())
}

/// The changes that remove the AppImage at `appdir` from `vars`. A variable loses its paths in
/// `appdir`, and a variable with no path left gets `None`, which removes it.
fn changes(
    vars: impl IntoIterator<Item = (String, String)>,
    appdir: &Path,
) -> Vec<(String, Option<String>)> {
    let inside = |entry: &str| Path::new(entry).starts_with(appdir);
    vars.into_iter()
        .filter_map(|(name, value)| {
            if APPIMAGE_ONLY.contains(&name.as_str()) {
                return Some((name, None));
            }
            if !value.split(':').any(inside) {
                return None;
            }
            // AppRun adds a `:` at the end when the variable was empty. An empty entry means the
            // current folder, so it goes to.
            let kept: Vec<&str> =
                value.split(':').filter(|entry| !entry.is_empty() && !inside(entry)).collect();
            Some((name, (!kept.is_empty()).then(|| kept.join(":"))))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn removes_the_appimage_from_the_environment() {
        let vars = [
            ("LD_LIBRARY_PATH", "/tmp/.mount_Edge1/usr/lib/:/tmp/.mount_Edge1/lib64/:"),
            ("PATH", "/tmp/.mount_Edge1/usr/bin/:/usr/local/bin:/usr/bin"),
            (
                "XDG_DATA_DIRS",
                "/tmp/.mount_Edge1/usr/share:/usr/share:/var/lib/flatpak/exports/share",
            ),
            ("PYTHONHOME", "/tmp/.mount_Edge1/usr/"),
            ("GTK_DATA_PREFIX", "/tmp/.mount_Edge1"),
            ("APPIMAGE", "/home/me/AppImages/edgestation.appimage"),
            ("GTK_THEME", "Adwaita:dark"),
            ("HOME", "/home/me"),
            ("OTHER", "/tmp/.mount_Edge12/usr/lib"),
        ];
        let vars = vars.map(|(name, value)| (name.to_owned(), value.to_owned()));
        let changes = changes(vars, Path::new("/tmp/.mount_Edge1"));
        let changes: Vec<_> =
            changes.iter().map(|(name, value)| (name.as_str(), value.as_deref())).collect();
        assert_eq!(
            changes,
            [
                ("LD_LIBRARY_PATH", None),
                ("PATH", Some("/usr/local/bin:/usr/bin")),
                ("XDG_DATA_DIRS", Some("/usr/share:/var/lib/flatpak/exports/share")),
                ("PYTHONHOME", None),
                ("GTK_DATA_PREFIX", None),
                ("APPIMAGE", None),
                ("GTK_THEME", None),
            ]
        );
    }
}
