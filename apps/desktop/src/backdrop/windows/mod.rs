//! A glass window leaves itself out of screen captures (`WDA_EXCLUDEFROMCAPTURE`), so Desktop
//! Duplication of its area shows what is behind it.

mod duplication;
mod image;

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};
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

const RESOLUTION: f64 = 0.5;
/// CSS pixels. The rim bends up to about 20 px past the edge, and the blur reaches a few more.
const REACH: f64 = 26.0;
const WAIT: Duration = Duration::from_millis(100);
const PLACE_INTERVAL: Duration = Duration::from_millis(500);
const RETRY: Duration = Duration::from_secs(2);

pub fn start<R: Runtime>(window: &Window<R>, channel: Channel, ms: u64) -> Result<(), String> {
    let hwnd = window.hwnd().map_err(|error| error.to_string())?;
    let Some(run) = subscribe(hwnd.0 as isize, channel, interval(ms)) else { return Ok(()) };
    // Without this, the capture sees the glass and feeds it back into the glass. Only the main
    // thread, wich owns the window, can make this call.
    if let Err(error) = unsafe { SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE) } {
        ended(run);
        return Err(format!("could not leave the window out of screen captures: {error}"));
    }
    let window = hwnd.0 as isize;
    let spawned =
        thread::Builder::new().name("glass-backdrop".into()).spawn(move || capture(window, run));
    if let Err(error) = spawned {
        ended(run);
        return Err(error.to_string());
    }
    Ok(())
}

pub fn stop<R: Runtime>(window: &Window<R>) -> Result<(), String> {
    let hwnd = window.hwnd().map_err(|error| error.to_string())?;
    lock(&CAPTURES).retain(|capture| capture.window != hwnd.0 as isize);
    unsafe { SetWindowDisplayAffinity(hwnd, WDA_NONE) }.map_err(|error| error.to_string())
}

pub fn set_interval<R: Runtime>(window: &Window<R>, ms: u64) {
    let Ok(hwnd) = window.hwnd() else { return };
    let mut captures = lock(&CAPTURES);
    if let Some(capture) = captures.iter_mut().find(|capture| capture.window == hwnd.0 as isize) {
        capture.interval = interval(ms);
    }
}

fn interval(ms: u64) -> Duration {
    Duration::from_millis(ms.clamp(16, 1000))
}

pub fn set_shown<R: Runtime>(window: &Window<R>, left: i32, top: i32, right: i32, bottom: i32) {
    if let Ok(hwnd) = window.hwnd() {
        *lock(&SHOWN) = (hwnd.0 as isize, Rect { left, top, right, bottom });
    }
}

static SHOWN: Mutex<(isize, Rect)> = Mutex::new((0, Rect { left: 0, top: 0, right: 0, bottom: 0 }));

struct Capture {
    run: u64,
    window: isize,
    channel: Channel,
    last: Vec<u8>,
    interval: Duration,
}

static CAPTURES: Mutex<Vec<Capture>> = Mutex::new(Vec::new());
static NEXT_RUN: AtomicU64 = AtomicU64::new(1);

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

fn subscribe(window: isize, channel: Channel, interval: Duration) -> Option<u64> {
    let mut captures = lock(&CAPTURES);
    if let Some(capture) = captures.iter_mut().find(|capture| capture.window == window) {
        if !capture.last.is_empty() {
            send_to(&channel, capture.last.clone());
        }
        capture.channel = channel;
        capture.interval = interval;
        return None;
    }
    let run = NEXT_RUN.fetch_add(1, Ordering::Relaxed);
    captures.push(Capture { run, window, channel, last: Vec::new(), interval });
    Some(run)
}

fn running(run: u64) -> bool {
    lock(&CAPTURES).iter().any(|capture| capture.run == run)
}

fn ended(run: u64) {
    lock(&CAPTURES).retain(|capture| capture.run != run);
}

fn send(run: u64, (width, height): (u32, u32), pixels: &[u8]) {
    let (channel, frame) = {
        let mut captures = lock(&CAPTURES);
        let Some(capture) = captures.iter_mut().find(|capture| capture.run == run) else { return };
        let start = header(width, height);
        let same = capture.last.len() == start.len() + pixels.len()
            && capture.last[..start.len()] == start
            && capture.last[start.len()..] == *pixels;
        if same {
            return;
        }
        capture.last.clear();
        capture.last.extend_from_slice(&start);
        capture.last.extend_from_slice(pixels);
        (capture.channel.clone(), capture.last.clone())
    };
    send_to(&channel, frame);
}

fn send_to(channel: &Channel, frame: Vec<u8>) {
    if let Err(error) = channel.send(InvokeResponseBody::Raw(frame)) {
        eprintln!("could not send the picture behind the glass: {error}");
    }
}

/// A capture that stops can hold its duplication for a moment, and a second duplication of the
/// same output can fail. So a new capture behind the same window waits for the one before.
struct OneAtATime(isize);

static THREADS: (Mutex<Vec<isize>>, Condvar) = (Mutex::new(Vec::new()), Condvar::new());

impl OneAtATime {
    fn wait(window: isize) -> Self {
        let (windows, changed) = &THREADS;
        let mut windows = lock(windows);
        while windows.contains(&window) {
            windows = changed.wait(windows).unwrap_or_else(PoisonError::into_inner);
        }
        windows.push(window);
        Self(window)
    }
}

impl Drop for OneAtATime {
    fn drop(&mut self) {
        let (windows, changed) = &THREADS;
        lock(windows).retain(|window| *window != self.0);
        changed.notify_all();
    }
}

#[derive(Clone, Copy, PartialEq)]
struct Place {
    window: Rect,
    monitor: Rect,
    scale: f64,
}

impl Place {
    fn of(hwnd: HWND) -> windows::core::Result<Self> {
        let mut client = RECT::default();
        let mut origin = POINT::default();
        let mut info =
            MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..MONITORINFO::default() };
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

    fn picture(self) -> (u32, u32) {
        let pixels = |physical: i32| {
            (f64::from(physical.max(1)) / self.scale * RESOLUTION).round().max(1.0) as u32
        };
        (pixels(self.window.width()), pixels(self.window.height()))
    }
}

fn capture(window: isize, run: u64) {
    let _only = OneAtATime::wait(window);

    let hwnd = HWND(window as *mut _);
    let mut duplicator: Option<Duplicator> = None;
    let mut placed: Option<(Place, Instant)> = None;
    let mut shown_before = Rect::default();
    let mut failing = false;

    while running(run) {
        if !unsafe { IsWindow(Some(hwnd)) }.as_bool() {
            ended(run);
            return;
        }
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
                    eprintln!("could not find the place of the glass window: {error}");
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
                        eprintln!("could not read the screen behind the glass: {error}");
                    }
                    failing = true;
                    thread::sleep(RETRY);
                    continue;
                }
            }
        }
        let Some(source) = duplicator.as_mut() else { continue };

        let shown_in_window = match *lock(&SHOWN) {
            (clipped, shown) if clipped == window && !shown.is_empty() => shown,
            _ => place.window.offset(-place.window.left, -place.window.top),
        };
        let reach = (REACH * place.scale).round() as i32;
        let shown = shown_in_window
            .offset(place.window.left, place.window.top)
            .grown(reach)
            .intersect(place.window);
        let mut read = shown != shown_before && source.stale();
        shown_before = shown;

        match source.next(place.window, shown, WAIT) {
            Ok(Next::Idle) if !read => continue,
            Ok(Next::Shown) => read = true,
            Ok(_) => {}
            Err(error) => {
                if !failing {
                    eprintln!("the screen behind the glass is out of reach for now: {error}");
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
                    eprintln!("could not read the screen behind the glass: {error}");
                    duplicator = None;
                    thread::sleep(RETRY);
                    continue;
                }
            }
        }
        // Changes in the meantime add up in the next desktop image.
        let pause = lock(&CAPTURES).iter().find(|capture| capture.run == run).map(|c| c.interval);
        thread::sleep(pause.unwrap_or(WAIT));
    }
}
