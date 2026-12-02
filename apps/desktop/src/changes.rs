//! Change events to the windows that show widgets. While a widget listens, a watch sends one when
//! the system tells it that something changed. The widgets then read the new values.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use tauri::webview::{PageLoadEvent, PageLoadPayload};
use tauri::{AppHandle, Emitter, Runtime, Webview};

/// The window of the Edge.
pub const EDGE: &str = "edge";

/// The label of the web view whose page starts to load. The widgets that listened in it are gone
/// then.
pub fn reloading<'a, R: Runtime>(
    page: &'a Webview<R>,
    payload: &PageLoadPayload<'_>,
) -> Option<&'a str> {
    (payload.event() == PageLoadEvent::Started).then(|| page.label())
}

/// True when the Edge page starts to load. The widgets that listened are gone then, so the
/// watches stop.
pub fn edge_reloads<R: Runtime>(page: &Webview<R>, payload: &PageLoadPayload<'_>) -> bool {
    reloading(page, payload) == Some(EDGE)
}

/// The windows that listen to one stream, by label. The Edge and Ambient can both listen, so
/// the stream stops only when the last of them stops.
pub struct Listeners(Mutex<Vec<String>>);

impl Listeners {
    pub const fn new() -> Self {
        Self(Mutex::new(Vec::new()))
    }

    /// Adds the window `label` when `on` is true, else removes it. Then calls `apply` with two
    /// values: true if a window listened before, and true if a window listens now. The lock holds
    /// during `apply`, so two windows cannot start and stop the watch out of order.
    pub fn update<T>(&self, label: &str, on: bool, apply: impl FnOnce(bool, bool) -> T) -> T {
        let mut labels = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        let before = !labels.is_empty();
        labels.retain(|listener| listener != label);
        if on {
            labels.push(label.to_owned());
        }
        apply(before, !labels.is_empty())
    }
}

/// The minimum time between two events of one kind. A burst, for example a slider drag in the
/// volume flyout, sends one event at once and one event when it stops.
const THROTTLE: Duration = Duration::from_millis(100);

/// An event that goes to the windows at most once per `THROTTLE`. Only the windows that listen to
/// it get it.
pub struct Throttled {
    event: &'static str,
    /// The time of the last event.
    last: Mutex<Option<Instant>>,
    /// True while one more event waits for the throttle.
    pending: AtomicBool,
}

impl Throttled {
    pub const fn new(event: &'static str) -> Self {
        Self { event, last: Mutex::new(None), pending: AtomicBool::new(false) }
    }

    /// Tells the windows that something changed, at most once per `THROTTLE`.
    pub fn send(&'static self, app: &AppHandle) {
        let mut last = self.last.lock().unwrap_or_else(PoisonError::into_inner);
        let now = Instant::now();
        match *last {
            Some(at) if now - at < THROTTLE => {
                if !self.pending.swap(true, Ordering::AcqRel) {
                    let app = app.clone();
                    let wait = THROTTLE - (now - at);
                    tauri::async_runtime::spawn_blocking(move || {
                        thread::sleep(wait);
                        self.pending.store(false, Ordering::Release);
                        *self.last.lock().unwrap_or_else(PoisonError::into_inner) =
                            Some(Instant::now());
                        self.emit(&app);
                    });
                }
            }
            _ => {
                *last = Some(now);
                drop(last);
                self.emit(app);
            }
        }
    }

    fn emit(&self, app: &AppHandle) {
        if let Err(error) = app.emit(self.event, ()) {
            eprintln!("failed to send {}: {error}", self.event);
        }
    }
}
