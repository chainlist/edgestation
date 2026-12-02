import { describe, expect, it } from 'vitest';
import type { BackdropFrame } from './renderer.ts';
import { brightnessBehind, toneFor } from './tone.ts';

/** A picture of `width` x `height` whose left half is `left` and right half is `right` (RGB). */
function picture(
	width: number,
	height: number,
	left: [number, number, number],
	right: [number, number, number],
	order: BackdropFrame['order'] = 'rgba'
): BackdropFrame {
	const pixels = new Uint8Array(width * height * 4);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const [red, green, blue] = x < width / 2 ? left : right;
			const at = (y * width + x) * 4;
			const [r, b] = order === 'bgra' ? [2, 0] : [0, 2];
			pixels[at + r] = red;
			pixels[at + 1] = green;
			pixels[at + b] = blue;
			pixels[at + 3] = 255;
		}
	}
	return { width, height, pixels, order };
}

describe('brightnessBehind', () => {
	const view = { width: 200, height: 100 };

	it('reads only the part of the picture behind the shape', () => {
		// The picture is at half the resolution of the view.
		const frame = picture(100, 50, [255, 255, 255], [0, 0, 0]);
		expect(brightnessBehind(frame, { x: 0, y: 0, width: 100, height: 100 }, view)).toBeCloseTo(1);
		expect(brightnessBehind(frame, { x: 100, y: 0, width: 100, height: 100 }, view)).toBe(0);
		expect(brightnessBehind(frame, { x: 0, y: 0, width: 200, height: 100 }, view)).toBeCloseTo(0.5);
	});

	it('weighs green the most, as the eye does', () => {
		const green = picture(100, 50, [0, 255, 0], [0, 255, 0]);
		const blue = picture(100, 50, [0, 0, 255], [0, 0, 255]);
		const all = { x: 0, y: 0, width: 200, height: 100 };
		expect(brightnessBehind(green, all, view)).toBeCloseTo(0.7152);
		expect(brightnessBehind(blue, all, view)).toBeCloseTo(0.0722);
	});

	it('reads the BGRA pixels of the host', () => {
		const red = picture(100, 50, [255, 0, 0], [255, 0, 0], 'bgra');
		expect(brightnessBehind(red, { x: 0, y: 0, width: 200, height: 100 }, view)).toBeCloseTo(
			0.2126
		);
	});

	it('knows nothing of a shape outside the picture', () => {
		const frame = picture(100, 50, [255, 255, 255], [255, 255, 255]);
		expect(brightnessBehind(frame, { x: 300, y: 0, width: 50, height: 50 }, view)).toBeUndefined();
	});
});

describe('toneFor', () => {
	it('turns light only over a clearly bright backdrop, and dark only over a clearly dim one', () => {
		expect(toneFor('dark', 0.55)).toBe('dark');
		expect(toneFor('dark', 0.7)).toBe('light');
		expect(toneFor('light', 0.5)).toBe('light');
		expect(toneFor('light', 0.3)).toBe('dark');
	});
});
