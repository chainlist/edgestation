//! Screen capture with DXGI Desktop Duplication. DWM hands over each new desktop image with the
//! areas that changed since the last one. A frame that changes nothing behind Ambient costs no
//! copy at all. One that does is copied on the GPU, and read back only when the change is behind
//! the part of Ambient that shows. Windows excluded from capture, like Ambient, are not in the
//! image.
//!
//! A screen grab with GDI costs about 20 ms however small the area, because DWM then composes a
//! copy of the whole desktop. That is why this module does not fall back to it: when duplication
//! fails, the glass shows a plain tint.

use std::time::Duration;

use windows::Win32::Foundation::{E_NOTIMPL, HMODULE, RECT};
use windows::Win32::Graphics::Direct3D::D3D_DRIVER_TYPE_UNKNOWN;
use windows::Win32::Graphics::Direct3D11::{
    D3D11_BOX, D3D11_CPU_ACCESS_READ, D3D11_CREATE_DEVICE_FLAG, D3D11_MAP_READ,
    D3D11_MAPPED_SUBRESOURCE, D3D11_SDK_VERSION, D3D11_TEXTURE2D_DESC, D3D11_USAGE,
    D3D11_USAGE_DEFAULT, D3D11_USAGE_STAGING, D3D11CreateDevice, ID3D11Device, ID3D11DeviceContext,
    ID3D11Texture2D,
};
use windows::Win32::Graphics::Dxgi::Common::{
    DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_MODE_ROTATION_IDENTITY, DXGI_MODE_ROTATION_UNSPECIFIED,
    DXGI_SAMPLE_DESC,
};
use windows::Win32::Graphics::Dxgi::{
    CreateDXGIFactory1, DXGI_ERROR_NOT_FOUND, DXGI_ERROR_WAIT_TIMEOUT, DXGI_OUTDUPL_FRAME_INFO,
    DXGI_OUTDUPL_MOVE_RECT, IDXGIAdapter1, IDXGIFactory1, IDXGIOutput, IDXGIOutput1, IDXGIOutput5,
    IDXGIOutputDuplication, IDXGIResource,
};
use windows::core::{Error, Interface, Result};

use super::image::{Rect, downsample};

/// What a wait for the next desktop image gave.
pub enum Next {
    /// Nothing changed on screen before the wait ran out.
    Idle,
    /// The screen changed, but not behind the window.
    Unchanged,
    /// The screen changed behind the window, but not behind the part that shows.
    Hidden,
    /// The screen changed behind the part of the window that shows.
    Shown,
}

pub struct Duplicator {
    device: ID3D11Device,
    context: ID3D11DeviceContext,
    duplication: IDXGIOutputDuplication,
    /// The duplicated monitor, in desktop pixels.
    monitor: Rect,
    /// The area behind the window, on the GPU, as of the last change there.
    copy: Option<Texture>,
    /// A texture that the CPU can read, the size of `copy`.
    staging: Option<Texture>,
    /// True when `copy` holds changes that `read` did not read yet.
    stale: bool,
    /// True until the first desktop image that DWM presented. That one counts as a change
    /// everywhere, so the glass does not wait for a change behind it to show something.
    fresh: bool,
    /// Room for the changed areas. u64 keeps it aligned for RECT and DXGI_OUTDUPL_MOVE_RECT.
    metadata: Vec<u64>,
    /// The last area read at full size, BGRA, rows without padding. A read that finds the same
    /// pixels skips the shrink: the window's own repaints mark its area changed.
    full: Vec<u8>,
    /// The last picture read, BGRA, top row first.
    pixels: Vec<u8>,
}

struct Texture {
    texture: ID3D11Texture2D,
    size: (u32, u32),
}

impl Duplicator {
    /// Starts to duplicate the monitor at `monitor`, in desktop pixels.
    pub fn new(monitor: Rect) -> Result<Self> {
        // SAFETY: plain COM calls. Each interface counts its references and is released on drop.
        unsafe {
            let factory: IDXGIFactory1 = CreateDXGIFactory1()?;
            let (adapter, output) = find_output(&factory, monitor)?;

            // An adapter requires the UNKNOWN driver type.
            let (mut device, mut context) = (None, None);
            D3D11CreateDevice(
                &adapter,
                D3D_DRIVER_TYPE_UNKNOWN,
                HMODULE::default(),
                D3D11_CREATE_DEVICE_FLAG(0),
                None,
                D3D11_SDK_VERSION,
                Some(&raw mut device),
                None,
                Some(&raw mut context),
            )?;
            let (Some(device), Some(context)) = (device, context) else {
                return Err(Error::empty());
            };

            // With an HDR display, the desktop image is in floating point. DuplicateOutput1 then
            // converts it to the one format that this code reads. Older systems have only
            // DuplicateOutput, which gives the image as it is.
            let duplication = match output.cast::<IDXGIOutput5>() {
                Ok(output) => output.DuplicateOutput1(&device, 0, &[DXGI_FORMAT_B8G8R8A8_UNORM]),
                Err(error) => Err(error),
            }
            .or_else(|_| output.cast::<IDXGIOutput1>()?.DuplicateOutput(&device))?;
            let desc = duplication.GetDesc();
            let rotated = desc.Rotation != DXGI_MODE_ROTATION_IDENTITY
                && desc.Rotation != DXGI_MODE_ROTATION_UNSPECIFIED;
            if desc.DesktopImageInSystemMemory.as_bool()
                || desc.ModeDesc.Format != DXGI_FORMAT_B8G8R8A8_UNORM
                || rotated
            {
                return Err(Error::new(
                    E_NOTIMPL,
                    "the desktop image is in system memory, in HDR or rotated",
                ));
            }

            Ok(Self {
                device,
                context,
                duplication,
                monitor,
                copy: None,
                staging: None,
                stale: false,
                fresh: true,
                metadata: Vec::new(),
                full: Vec::new(),
                pixels: Vec::new(),
            })
        }
    }

    /// True when the area behind the window changed since the last `read`.
    pub fn stale(&self) -> bool {
        self.stale
    }

    /// Waits up to `wait` for the desktop to change. If it changed behind `window` (desktop
    /// pixels), keeps a copy of that area for `read`. `shown` is the part of the window that shows,
    /// also in desktop pixels.
    pub fn next(&mut self, window: Rect, shown: Rect, wait: Duration) -> Result<Next> {
        let mut info = DXGI_OUTDUPL_FRAME_INFO::default();
        let mut resource: Option<IDXGIResource> = None;
        let timeout = u32::try_from(wait.as_millis()).unwrap_or(u32::MAX);
        // SAFETY: both out pointers are valid during the call.
        match unsafe {
            self.duplication.AcquireNextFrame(timeout, &raw mut info, &raw mut resource)
        } {
            Ok(()) => {}
            Err(error) if error.code() == DXGI_ERROR_WAIT_TIMEOUT => return Ok(Next::Idle),
            // Lost on display changes, the lock screen and exclusive full screen.
            Err(error) => return Err(error),
        }
        let next = self.take(&info, resource.as_ref(), window, shown);
        // SAFETY: a frame was acquired above, and must be released before the next one. The
        // copy out of it is already queued.
        let released = unsafe { self.duplication.ReleaseFrame() };
        let next = next?;
        released?;
        Ok(next)
    }

    /// Copies the area behind `window` out of the acquired frame if it changed there.
    fn take(
        &mut self,
        info: &DXGI_OUTDUPL_FRAME_INFO,
        resource: Option<&IDXGIResource>,
        window: Rect,
        shown: Rect,
    ) -> Result<Next> {
        // A time of 0 means that only the pointer moved. The first frame of a duplication has 0
        // too, and a black image.
        if info.LastPresentTime == 0 {
            return Ok(Next::Unchanged);
        }
        let fresh = std::mem::take(&mut self.fresh);
        // The areas in the coordinates of the monitor, and the part of the window on it.
        let (left, top) = (self.monitor.left, self.monitor.top);
        let local = window.offset(-left, -top);
        let screen =
            Rect { left: 0, top: 0, right: self.monitor.width(), bottom: self.monitor.height() };
        let visible = local.intersect(screen);
        let Some(resource) = resource.filter(|_| !visible.is_empty()) else {
            return Ok(Next::Unchanged);
        };
        let (behind, shown) = if fresh {
            (true, true)
        } else {
            self.touched(info, visible, shown.offset(-left, -top))?
        };
        if !behind {
            return Ok(Next::Unchanged);
        }

        let size = (local.width().unsigned_abs(), local.height().unsigned_abs());
        let copy = texture(&self.device, &mut self.copy, size, D3D11_USAGE_DEFAULT)?;
        let source = D3D11_BOX {
            left: visible.left.unsigned_abs(),
            top: visible.top.unsigned_abs(),
            front: 0,
            right: visible.right.unsigned_abs(),
            bottom: visible.bottom.unsigned_abs(),
            back: 1,
        };
        // SAFETY: the box lies in the desktop image, and its place in `copy` fits in it, because
        // `visible` is the part of the window on the monitor.
        unsafe {
            let desktop: ID3D11Texture2D = resource.cast()?;
            self.context.CopySubresourceRegion(
                &copy,
                0,
                (visible.left - local.left).unsigned_abs(),
                (visible.top - local.top).unsigned_abs(),
                0,
                &desktop,
                0,
                Some(&raw const source),
            );
        }
        self.stale = true;
        Ok(if shown { Next::Shown } else { Next::Hidden })
    }

    /// Whether the changes of this frame touch `window`, and whether they touch `shown`.
    fn touched(
        &mut self,
        info: &DXGI_OUTDUPL_FRAME_INFO,
        window: Rect,
        shown: Rect,
    ) -> Result<(bool, bool)> {
        let bytes = info.TotalMetadataBufferSize;
        if bytes == 0 {
            // No list of changes: count it as a change everywhere.
            return Ok((true, true));
        }
        self.metadata.resize((bytes as usize).div_ceil(size_of::<u64>()), 0);
        let buffer = self.metadata.as_mut_ptr();
        let (mut behind, mut over) = (false, false);
        let mut check = |rect: Rect| {
            behind |= rect.overlaps(window);
            over |= rect.overlaps(shown);
        };
        // SAFETY: the buffer holds `bytes` bytes and is aligned for both types. Only the part that
        // DXGI reports as written is read.
        unsafe {
            let mut used = 0;
            self.duplication.GetFrameMoveRects(bytes, buffer.cast(), &raw mut used)?;
            let moves = std::slice::from_raw_parts(
                buffer.cast::<DXGI_OUTDUPL_MOVE_RECT>(),
                used as usize / size_of::<DXGI_OUTDUPL_MOVE_RECT>(),
            );
            moves.iter().for_each(|m| check(m.DestinationRect.into()));
            let mut used = 0;
            self.duplication.GetFrameDirtyRects(bytes, buffer.cast(), &raw mut used)?;
            let dirty = std::slice::from_raw_parts(
                buffer.cast::<RECT>(),
                used as usize / size_of::<RECT>(),
            );
            dirty.iter().for_each(|r| check((*r).into()));
        }
        Ok((behind, over))
    }

    /// Reads the area behind the window, shrunk to `size`, as BGRA pixels, top row first.
    pub fn read(&mut self, size: (u32, u32)) -> Result<&[u8]> {
        let Some(Texture { texture: copy, size: (width, height) }) = &self.copy else {
            return Err(Error::empty());
        };
        let (copy, width, height) = (copy.clone(), *width, *height);
        let staging =
            texture(&self.device, &mut self.staging, (width, height), D3D11_USAGE_STAGING)?;
        let mut changed;
        // SAFETY: both textures have the same size and format. The mapped memory is read only
        // while it is mapped, and holds `height` rows of `RowPitch` bytes.
        unsafe {
            self.context.CopyResource(&staging, &copy);
            let mut mapped = D3D11_MAPPED_SUBRESOURCE::default();
            self.context.Map(&staging, 0, D3D11_MAP_READ, 0, Some(&raw mut mapped))?;
            let pitch = mapped.RowPitch as usize;
            let row = width as usize * 4;
            let len = pitch * (height as usize - 1) + row;
            let src = std::slice::from_raw_parts(mapped.pData.cast::<u8>(), len);
            changed = self.full.len() != row * height as usize;
            self.full.resize(row * height as usize, 0);
            for (kept, new) in self.full.chunks_exact_mut(row).zip(src.chunks(pitch)) {
                if *kept != new[..row] {
                    kept.copy_from_slice(&new[..row]);
                    changed = true;
                }
            }
            self.context.Unmap(&staging, 0);
        }
        if changed || self.pixels.len() != size.0 as usize * size.1 as usize * 4 {
            downsample(&self.full, width as usize * 4, (width, height), &mut self.pixels, size);
        }
        self.stale = false;
        Ok(&self.pixels)
    }
}

/// The texture in `slot` if it has `size`, or a new one of `usage` (DEFAULT for the GPU, STAGING
/// for the CPU) that takes its place.
fn texture(
    device: &ID3D11Device,
    slot: &mut Option<Texture>,
    size: (u32, u32),
    usage: D3D11_USAGE,
) -> Result<ID3D11Texture2D> {
    if let Some(texture) = slot.as_ref().filter(|texture| texture.size == size) {
        return Ok(texture.texture.clone());
    }
    let staging = usage == D3D11_USAGE_STAGING;
    let desc = D3D11_TEXTURE2D_DESC {
        Width: size.0,
        Height: size.1,
        MipLevels: 1,
        ArraySize: 1,
        Format: DXGI_FORMAT_B8G8R8A8_UNORM,
        SampleDesc: DXGI_SAMPLE_DESC { Count: 1, Quality: 0 },
        Usage: usage,
        BindFlags: 0,
        CPUAccessFlags: if staging { D3D11_CPU_ACCESS_READ.0 as u32 } else { 0 },
        MiscFlags: 0,
    };
    let mut texture = None;
    // SAFETY: `desc` describes a valid texture.
    unsafe { device.CreateTexture2D(&raw const desc, None, Some(&raw mut texture))? };
    let texture = texture.ok_or_else(Error::empty)?;
    *slot = Some(Texture { texture: texture.clone(), size });
    Ok(texture)
}

/// The adapter and the output that show `monitor`.
fn find_output(factory: &IDXGIFactory1, monitor: Rect) -> Result<(IDXGIAdapter1, IDXGIOutput)> {
    let missing = |error: &Error| error.code() == DXGI_ERROR_NOT_FOUND;
    // SAFETY: plain enumeration. Each call returns a new reference.
    unsafe {
        for a in 0.. {
            let adapter = match factory.EnumAdapters1(a) {
                Ok(adapter) => adapter,
                Err(error) if missing(&error) => break,
                Err(error) => return Err(error),
            };
            for o in 0.. {
                let output = match adapter.EnumOutputs(o) {
                    Ok(output) => output,
                    Err(error) if missing(&error) => break,
                    Err(error) => return Err(error),
                };
                if Rect::from(output.GetDesc()?.DesktopCoordinates) == monitor {
                    return Ok((adapter, output));
                }
            }
        }
    }
    Err(Error::new(DXGI_ERROR_NOT_FOUND, "no display output shows the monitor of Ambient"))
}
