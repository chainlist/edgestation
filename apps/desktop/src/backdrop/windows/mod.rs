//! The Windows side. Ambient leaves itself out of screen captures (`WDA_EXCLUDEFROMCAPTURE`), so a
//! capture of the area of its window shows what is behind it. A thread reads that area with
//! Desktop Duplication (`duplication.rs`) and sends it to the page.

mod duplication;
mod image;

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{Runtime, Window};
use windows::Win32::Foundation::{HWND, POINT, RECT};
use windows::Win32::Graphics::Gdi::{
    ClientToScreen, GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromWindow,
};
use windows::Win32::UI::HiDpi::GetDpiForWindow;
use windows::Win32::UI::WindowsAndMessaging::{
    GetClientRect, IsWindow, IsWindowVisible, SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE,
    WDA_NONE,
};

use duplication::{Duplicator, Next};
use image::{Rect, header};

/// Pixels of the picture for each CSS pixel. The glass blurs it, so half is plenty.
const RESOLUTION: f64 = 0.5;
/// How far around the part of Ambient that shows the glass reads the picture, in CSS pixels. The
/// rim bends what lies up to about 20 px past the edge, and the blur reaches a few more.
const REACH: f64 = 26.0;
/// The shortest time between two pictures while Ambient is open, and while it is closed.
const OPEN_INTERVAL: Duration = Duration::from_millis(33);
const CLOSED_INTERVAL: Duration = Duration::from_millis(80);
/// The longest wait for a change on screen. The thread then looks at the window again.
const WAIT: Duration = Duration::from_millis(100);
/// How often the thread reads the place of the window again, to follow display changes.
const PLACE_INTERVAL: Duration = Duration::from_millis(500);
/// The pause after a failure, so that a retry does not spin.
const RETRY: Duration = Duration::from_secs(2);

pub fn start<R: Runtime>(window: &Window<R>, channel: Channel) -> Result<(), String> {
    let hwnd = window.hwnd().map_err(|error| error.to_string())?;
    let Some(run) = subscribe(hwnd.0 as isize, channel) else { return Ok(()) };
    // Without this, the capture would see the glass and feed it back into the glass. Sync
    // commands run on the main thread, wich owns the window, as this call requires.
    // SAFETY: a plain call on a window of this app.
    if let Err(error) = unsafe { SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE) } {
        ended(run);
        return Err(format!("could not leave Ambient out of screen captures: {error}"));
    }
    let window = hwnd.0 as isize;
    let spawned =
        thread::Builder::new().name("ambient-backdrop".into()).spawn(move || capture(window, run));
    if let Err(error) = spawned {
        ended(run);
        return Err(error.to_string());
    }
    Ok(())
}

pub fn stop<R: Runtime>(window: &Window<R>) -> Result<(), String> {
    *lock(&STATE) = State::IDLE;
    let hwnd = window.hwnd().map_err(|error| error.to_string())?;
    // SAFETY: a plain call on a window of this app, on the main thread that owns it.
    unsafe { SetWindowDisplayAffinity(hwnd, WDA_NONE) }.map_err(|error| error.to_string())
}

pub fn set_shown(left: i32, top: i32, right: i32, bottom: i32) {
    *lock(&SHOWN) = Rect { left, top, right, bottom };
}

/// The part of Ambient that shows, in physical pixels of its window. Empty before the first clip.
static SHOWN: Mutex<Rect> = Mutex::new(Rect { left: 0, top: 0, right: 0, bottom: 0 });

/// The capture that runs, and the page that gets its pictures.
struct State {
    /// The number of the capture that runs, or 0 for none. A capture stops when it changes.
    run: u64,
    /// The window that the capture reads behind, as its HWND.
    window: isize,
    /// The Ambient page that gets the pictures.
    channel: Option<Channel>,
    /// The last picture sent, with its header, for a page that subscribes again.
    last: Vec<u8>,
}

impl State {
    const IDLE: Self = Self { run: 0, window: 0, channel: None, last: Vec::new() };
}

static STATE: Mutex<State> = Mutex::new(State::IDLE);
/// The number of the next capture. 0 means none, so it starts at 1.
static NEXT_RUN: AtomicU64 = AtomicU64::new(1);

/// A lock that a panic in another thread does not spoil. The values stay valid after any panic.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Gives the pictures behind `window` to `channel`. Returns the number of a new capture that the
/// caller starts, or `None` when a capture already runs for this window. The channel then gets
/// the last picture at once.
fn subscribe(window: isize, channel: Channel) -> Option<u64> {
    let mut state = lock(&STATE);
    if state.run != 0 && state.window == window {
        if !state.last.is_empty() {
            send_to(&channel, state.last.clone());
        }
        state.channel = Some(channel);
        return None;
    }
    let run = NEXT_RUN.fetch_add(1, Ordering::Relaxed);
    *state = State { run, window, channel: Some(channel), last: Vec::new() };
    Some(run)
}

/// True while capture `run` must go on.
fn running(run: u64) -> bool {
    lock(&STATE).run == run
}

/// Forgets capture `run`, which stopped by itself or could not start.
fn ended(run: u64) {
    let mut state = lock(&STATE);
    if state.run == run {
        *state = State::IDLE;
    }
}

/// Sends a picture of `size` to the page of capture `run`, unless it is the same as the last one.
fn send(run: u64, (width, height): (u32, u32), pixels: &[u8]) {
    let (channel, frame) = {
        let mut state = lock(&STATE);
        let start = header(width, height);
        let same = state.last.len() == start.len() + pixels.len()
            && state.last[..start.len()] == start
            && state.last[start.len()..] == *pixels;
        if state.run != run || same {
            return;
        }
        state.last.clear();
        state.last.extend_from_slice(&start);
        state.last.extend_from_slice(pixels);
        let Some(channel) = state.channel.clone() else { return };
        (channel, state.last.clone())
    };
    send_to(&channel, frame);
}

fn send_to(channel: &Channel, frame: Vec<u8>) {
    if let Err(error) = channel.send(InvokeResponseBody::Raw(frame)) {
        eprintln!("could not send the picture behind Ambient: {error}");
    }
}

/// Where the window is.
#[derive(Clone, Copy, PartialEq)]
struct Place {
    /// The client area of the window, in desktop pixels.
    window: Rect,
    /// The monitor that shows the window, in desktop pixels.
    monitor: Rect,
    /// Physical pixels for each CSS pixel.
    scale: f64,
}

impl Place {
    fn of(hwnd: HWND) -> windows::core::Result<Self> {
        let mut client = RECT::default();
        let mut origin = POINT::default();
        let mut info =
            MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..MONITORINFO::default() };
        // SAFETY: plain calls on a window of this app, with out pointers valid during each call.
        let dpi = unsafe {
            GetClientRect(hwnd, &raw mut client)?;
            ClientToScreen(hwnd, &raw mut origin).ok()?;
            let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            GetMonitorInfoW(monitor, &raw mut info).ok()?;
            GetDpiForWindow(hwnd)
        };
        Ok(Self {
            window: Rect::from(client).offset(origin.x, origin.y),
            monitor: info.rcMonitor.into(),
            scale: f64::from(dpi.max(1)) / 96.0,
        })
    }

    /// The size of a picture of the window.
    fn picture(self) -> (u32, u32) {
        let pixels = |physical: i32| {
            (f64::from(physical.max(1)) / self.scale * RESOLUTION).round().max(1.0) as u32
        };
        (pixels(self.window.width()), pixels(self.window.height()))
    }
}

/// Reads the screen behind window `window` and sends it to the page, until capture `run` stops or
/// the window closes.
fn capture(window: isize, run: u64) {
    // A capture that stops can still hold its duplication for a moment, and a second duplication
    // of the same output can fail. So a new capture waits for the one before.
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
    let _only = lock(&ONE_AT_A_TIME);

    let hwnd = HWND(window as *mut _);
    let mut duplicator: Option<Duplicator> = None;
    let mut placed: Option<(Place, Instant)> = None;
    let mut shown_before = Rect::default();
    // Only the first failure of a series shows in the log.
    let mut failing = false;

    while running(run) {
        // SAFETY: a plain call. A window that closed gives false.
        if !unsafe { IsWindow(Some(hwnd)) }.as_bool() {
            ended(run);
            return;
        }
        // Ambient hides while another app is full screen.
        // SAFETY: a plain call on a window that exists.
        if !unsafe { IsWindowVisible(hwnd) }.as_bool() {
            thread::sleep(WAIT);
            continue;
        }
        if placed.is_none_or(|(_, at)| at.elapsed() >= PLACE_INTERVAL) {
            match Place::of(hwnd) {
                Ok(now) => {
                    if placed.is_some_and(|(before, _)| before.monitor != now.monitor) {
                        duplicator = None;
                    }
                    placed = Some((now, Instant::now()));
                }
                Err(error) => {
                    eprintln!("could not find the place of Ambient: {error}");
                    thread::sleep(RETRY);
                    continue;
                }
            }
        }
        let Some((place, _)) = placed else { continue };

        if duplicator.is_none() {
            match Duplicator::new(place.monitor) {
                Ok(new) => duplicator = Some(new),
                Err(error) => {
                    if !failing {
                        eprintln!("could not read the screen behind Ambient: {error}");
                    }
                    failing = true;
                    thread::sleep(RETRY);
                    continue;
                }
            }
        }
        let Some(source) = duplicator.as_mut() else { continue };

        // The part of the window that shows, and the room around it that the glass reads.
        let shown_in_window = match *lock(&SHOWN) {
            shown if shown.is_empty() => place.window.offset(-place.window.left, -place.window.top),
            shown => shown,
        };
        let reach = (REACH * place.scale).round() as i32;
        let shown = shown_in_window
            .offset(place.window.left, place.window.top)
            .grown(reach)
            .intersect(place.window);
        // Ambient opened: the part that shows now may have changed while it was hidden.
        let mut read = shown != shown_before && source.stale();
        shown_before = shown;

        match source.next(place.window, shown, WAIT) {
            Ok(Next::Idle) if !read => continue,
            Ok(Next::Shown) => read = true,
            Ok(_) => {}
            Err(error) => {
                // Lost on display changes, the lock screen and exclusive full screen.
                if !failing {
                    eprintln!("the screen behind Ambient is out of reach for now: {error}");
                }
                failing = true;
                duplicator = None;
                thread::sleep(RETRY);
                continue;
            }
        }
        failing = false;
        if read {
            let size = place.picture();
            match source.read(size) {
                Ok(pixels) => send(run, size, pixels),
                Err(error) => {
                    eprintln!("could not read the screen behind Ambient: {error}");
                    duplicator = None;
                    thread::sleep(RETRY);
                    continue;
                }
            }
        }
        // Changes in the meantime add up in the next desktop image.
        let open = shown_in_window.area() * 4 > place.window.area();
        thread::sleep(if open { OPEN_INTERVAL } else { CLOSED_INTERVAL });
    }
}
