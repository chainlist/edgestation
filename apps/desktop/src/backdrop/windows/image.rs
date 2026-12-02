//! Rectangles and pixels of the pictures behind Ambient.

use windows::Win32::Foundation::RECT;

/// A rectangle in pixels. `right` and `bottom` are outside it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Rect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

impl Rect {
    pub fn width(self) -> i32 {
        self.right - self.left
    }

    pub fn height(self) -> i32 {
        self.bottom - self.top
    }

    pub fn is_empty(self) -> bool {
        self.width() <= 0 || self.height() <= 0
    }

    /// The area in pixels, 0 for an empty rectangle.
    pub fn area(self) -> i64 {
        if self.is_empty() { 0 } else { i64::from(self.width()) * i64::from(self.height()) }
    }

    /// The same rectangle, `dx` pixels to the right and `dy` pixels down.
    pub fn offset(self, dx: i32, dy: i32) -> Self {
        Self {
            left: self.left + dx,
            top: self.top + dy,
            right: self.right + dx,
            bottom: self.bottom + dy,
        }
    }

    /// The rectangle with `by` more pixels on each side.
    pub fn grown(self, by: i32) -> Self {
        Self {
            left: self.left - by,
            top: self.top - by,
            right: self.right + by,
            bottom: self.bottom + by,
        }
    }

    /// The part that both rectangles share. It can be empty.
    pub fn intersect(self, other: Self) -> Self {
        Self {
            left: self.left.max(other.left),
            top: self.top.max(other.top),
            right: self.right.min(other.right),
            bottom: self.bottom.min(other.bottom),
        }
    }

    pub fn overlaps(self, other: Self) -> bool {
        !self.intersect(other).is_empty()
    }
}

impl From<RECT> for Rect {
    fn from(rect: RECT) -> Self {
        Self { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
    }
}

/// The start of a picture: its width and height, little-endian.
pub fn header(width: u32, height: u32) -> [u8; 8] {
    let mut header = [0; 8];
    header[..4].copy_from_slice(&width.to_le_bytes());
    header[4..].copy_from_slice(&height.to_le_bytes());
    header
}

/// Shrinks the BGRA image `src` of `src_size`, with rows `pitch` bytes apart, to `dst_size` into
/// `dst`. Each pixel is the average of a block, not one pixel of it, so moving content does not
/// shimmer. The alpha of the result is opaque.
pub fn downsample(
    src: &[u8],
    pitch: usize,
    (src_width, src_height): (u32, u32),
    dst: &mut Vec<u8>,
    (dst_width, dst_height): (u32, u32),
) {
    /// For each pixel of the result, the range of source pixels that it averages.
    fn spans(src: u32, dst: u32) -> Vec<(usize, usize)> {
        let (src, dst) = (src as usize, dst.max(1) as usize);
        (0..dst)
            .map(|i| {
                let start = (i * src / dst).min(src.saturating_sub(1));
                let end = ((i + 1) * src / dst).clamp(start + 1, src.max(1));
                (start, end)
            })
            .collect()
    }

    let columns = spans(src_width, dst_width);
    let rows = spans(src_height, dst_height);
    dst.clear();
    dst.reserve(columns.len() * rows.len() * 4);
    for &(top, bottom) in &rows {
        for &(left, right) in &columns {
            let mut sum = [0u32; 3];
            for y in top..bottom {
                let row = &src[y * pitch + left * 4..y * pitch + right * 4];
                for pixel in row.as_chunks::<4>().0 {
                    sum[0] += u32::from(pixel[0]);
                    sum[1] += u32::from(pixel[1]);
                    sum[2] += u32::from(pixel[2]);
                }
            }
            let count = ((bottom - top) * (right - left)) as u32;
            // An average of bytes fits in a byte.
            dst.extend_from_slice(&[
                (sum[0] / count) as u8,
                (sum[1] / count) as u8,
                (sum[2] / count) as u8,
                255,
            ]);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{Rect, downsample, header};

    #[test]
    fn halves_by_averaging_blocks() {
        // A 4 x 2 image with rows 16 bytes apart, in B G R A.
        #[rustfmt::skip]
        let src = [
            0, 0, 0, 0,       100, 100, 100, 0,  10, 20, 30, 0,  10, 20, 30, 0,
            100, 100, 100, 0, 0, 0, 0, 0,        10, 20, 30, 0,  10, 20, 30, 0,
        ];
        let mut dst = Vec::new();
        downsample(&src, 16, (4, 2), &mut dst, (2, 1));
        assert_eq!(dst, [50, 50, 50, 255, 10, 20, 30, 255]);
    }

    #[test]
    fn skips_the_padding_at_the_end_of_rows() {
        // A 1 x 2 image with rows of 8 bytes, 4 of them padding.
        let src = [10, 10, 10, 0, 99, 99, 99, 99, 30, 30, 30, 0, 99, 99, 99, 99];
        let mut dst = Vec::new();
        downsample(&src, 8, (1, 2), &mut dst, (1, 1));
        assert_eq!(dst, [20, 20, 20, 255]);
    }

    #[test]
    fn shrinks_by_a_ratio_that_is_not_whole() {
        // 3 pixels to 2: the blocks are [0, 1) and [1, 3).
        let src = [0, 0, 0, 0, 60, 60, 60, 0, 120, 120, 120, 0];
        let mut dst = Vec::new();
        downsample(&src, 12, (3, 1), &mut dst, (2, 1));
        assert_eq!(dst, [0, 0, 0, 255, 90, 90, 90, 255]);
    }

    #[test]
    fn writes_the_size_little_endian() {
        assert_eq!(header(0x0102, 3), [2, 1, 0, 0, 3, 0, 0, 0]);
    }

    #[test]
    fn rectangles_overlap_only_when_they_share_pixels() {
        let a = Rect { left: 0, top: 0, right: 10, bottom: 10 };
        assert!(a.overlaps(Rect { left: 9, top: 9, right: 20, bottom: 20 }));
        // `right` and `bottom` are outside, so touching edges share no pixel.
        assert!(!a.overlaps(Rect { left: 10, top: 0, right: 20, bottom: 10 }));
        assert!(!a.overlaps(Rect::default()));
    }

    #[test]
    fn grows_moves_and_cuts_rectangles() {
        let a = Rect { left: 10, top: 10, right: 20, bottom: 30 };
        assert_eq!(a.grown(5), Rect { left: 5, top: 5, right: 25, bottom: 35 });
        assert_eq!(a.offset(100, -10), Rect { left: 110, top: 0, right: 120, bottom: 20 });
        let window = Rect { left: 0, top: 0, right: 15, bottom: 100 };
        assert_eq!(a.grown(5).intersect(window), Rect { left: 5, top: 5, right: 15, bottom: 35 });
        assert_eq!(a.area(), 200);
        assert_eq!(Rect { left: 5, top: 0, right: 0, bottom: 5 }.area(), 0);
    }
}
