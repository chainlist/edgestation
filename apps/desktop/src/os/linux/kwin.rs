//! Under Wayland, only the window manager can move the window of an other app. KWin (KDE Plasma
//! 6) does it on X11 and Wayland, through scripts that it gets over D-Bus.

use std::path::PathBuf;
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::Duration;

use super::dbus::{self, Bus};

const SERVICE: &str = "org.kde.KWin";
const PATH: &str = "/Scripting";
const INTERFACE: &str = "org.kde.kwin.Scripting";
/// The app then removes the script from KWin, also when the the started app opens no window.
const WAIT: Duration = Duration::from_secs(20);

/// `screen` is a connector name, such as `DP-1`. Call it before the app starts, or KWin can miss
/// the window. Does nothing outside KDE.
pub fn send_next_window(id: &str, screen: &str) -> Result<(), String> {
    static COUNT: AtomicU32 = AtomicU32::new(0);
    let name =
        format!("edgestation-{}-{}", std::process::id(), COUNT.fetch_add(1, Ordering::Relaxed));
    let path = std::env::temp_dir().join(format!("{name}.js"));
    std::fs::write(&path, script(id, screen)).map_err(|error| error.to_string())?;
    let loaded = dbus::with(Bus::Session, |bus| {
        let reply = bus.call_method(
            Some(SERVICE),
            PATH,
            Some(INTERFACE),
            "loadScript",
            &(path.to_string_lossy().as_ref(), name.as_str()),
        )?;
        if reply.body().deserialize::<i32>()? < 0 {
            return Ok(false);
        }
        bus.call_method(Some(SERVICE), PATH, Some(INTERFACE), "start", &())?;
        Ok(true)
    });
    match loaded {
        Ok(true) => {
            std::thread::spawn(move || unload(&name, path));
            Ok(())
        }
        Ok(false) => {
            let _ = std::fs::remove_file(&path);
            Err("KWin did not load the script".into())
        }
        Err(error) => {
            let _ = std::fs::remove_file(&path);
            if absent(&error) { Ok(()) } else { Err(error.to_string()) }
        }
    }
}

/// True when KWin is not on the bus, as outside KDE.
fn absent(error: &zbus::Error) -> bool {
    const UNKNOWN: &str = "org.freedesktop.DBus.Error.ServiceUnknown";
    match error {
        zbus::Error::MethodError(name, ..) => name.as_str() == UNKNOWN,
        zbus::Error::FDO(error) => matches!(**error, zbus::fdo::Error::ServiceUnknown(_)),
        _ => false,
    }
}

fn unload(name: &str, path: PathBuf) {
    std::thread::sleep(WAIT);
    let _ = dbus::with(Bus::Session, |bus| {
        bus.call_method(Some(SERVICE), PATH, Some(INTERFACE), "unloadScript", &(name,))
    });
    let _ = std::fs::remove_file(path);
}

/// KWin knows a window by the name of its desktop entry, without `.desktop`.
fn script(id: &str, screen: &str) -> String {
    let app = id.strip_suffix(".desktop").unwrap_or(id);
    // A JSON string is also a JavaScript string with escaped quotes.
    let quote = |text: &str| serde_json::to_string(text).unwrap_or_default();
    format!(
        r#"const app = {app};
const screen = {screen};
function place(window) {{
    if (!window.normalWindow || window.desktopFileName !== app) return;
    workspace.windowAdded.disconnect(place);
    const screens = workspace.screens;
    for (let i = 0; i < screens.length; i++) {{
        if (screens[i].name === screen) workspace.sendClientToScreen(window, screens[i]);
    }}
}}
workspace.windowAdded.connect(place);
"#,
        app = quote(app),
        screen = quote(screen),
    )
}

#[cfg(test)]
mod tests {
    use super::script;

    #[test]
    fn quotes_the_app_and_the_screen() {
        let script = script("we\"ird.desktop", "DP-1");
        assert!(script.contains(r#"const app = "we\"ird";"#), "{script}");
        assert!(script.contains(r#"const screen = "DP-1";"#), "{script}");
    }
}
