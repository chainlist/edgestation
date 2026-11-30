import { describe, expect, it } from 'vitest';
import { DEFAULT_FRAME, blurRadius, coverSize, dragFrame, widgetGlassVars } from './background';

const size = (width: number, height: number) => ({ width, height });
const xeneonEdge = size(2560, 720);

it('scales a large image down to just cover the screen', () => {
	expect(coverSize(size(3840, 2160), xeneonEdge)).toEqual(size(2560, 1440));
	expect(coverSize(size(7680, 4320), size(3840, 2160))).toEqual(size(3840, 2160));
	// A portrait screen, for example a rotated Edge, needs the image to cover its heigth.
	expect(coverSize(size(7680, 4320), size(720, 2560))).toEqual(size(4551, 2560));
});

it('keeps every pixel of a tall image a wide screen crops', () => {
	expect(coverSize(size(1440, 5120), xeneonEdge)).toEqual(size(1440, 5120));
});

it('never scales a small image up', () => {
	expect(coverSize(size(1920, 540), xeneonEdge)).toEqual(size(1920, 540));
});

it('never leaves the screen short of a pixel', () => {
	for (const [image, screen] of [
		[size(3001, 1999), size(1366, 768)],
		[size(4000, 3000), size(1080, 1920)],
		[size(2999, 851), xeneonEdge]
	]) {
		const { width, height } = coverSize(image, screen);
		expect(width).toBeGreaterThanOrEqual(Math.min(screen.width, image.width));
		expect(height).toBeGreaterThanOrEqual(Math.min(screen.height, image.height));
	}
});

it('maps blur from 0 to 1 onto a radius, clamped', () => {
	expect(blurRadius(0)).toBe(0);
	expect(blurRadius(0.5)).toBe(blurRadius(1) / 2);
	expect(blurRadius(2)).toBe(blurRadius(1));
	expect(blurRadius(-1)).toBe(0);
});

it('turns widget opacity and blur into card variables', () => {
	expect(widgetGlassVars(1, 0)).toEqual({
		'--widget-opacity': '100%',
		'--widget-backdrop': 'none'
	});
	expect(widgetGlassVars(0.6, 1)).toEqual({
		'--widget-opacity': '60%',
		'--widget-backdrop': `blur(${blurRadius(1)}cqmin)`
	});
	expect(widgetGlassVars(1.5, -1)['--widget-opacity']).toBe('100%');
});

describe('dragFrame', () => {
	const box = size(3200, 900);
	const wide = size(1600, 900);

	it('moves a cropped image with the pointer, only on the axis that it overflows', () => {
		// The image fills the width exactly, so only its height goes past the box (by 900 px).
		expect(dragFrame(DEFAULT_FRAME, 160, 90, box, wide)).toEqual({ x: 50, y: 40 });
	});

	it('moves a zoomed image along both axes', () => {
		const zoomed = { ...DEFAULT_FRAME, zoom: 2 };
		expect(dragFrame(zoomed, -320, 0, box, wide)).toEqual({ x: 60, y: 50 });
	});

	it('stops at the edges of the image', () => {
		expect(dragFrame(DEFAULT_FRAME, 0, 10_000, box, wide)).toEqual({ x: 50, y: 0 });
		expect(dragFrame(DEFAULT_FRAME, 0, -10_000, box, wide)).toEqual({ x: 50, y: 100 });
	});

	it('moves a fitted image between its bars', () => {
		const fit = { ...DEFAULT_FRAME, fit: 'fit' as const };
		expect(dragFrame(fit, 160, 90, box, wide)).toEqual({ x: 60, y: 50 });
	});

	it('moves a stretched image only when zoomed', () => {
		const stretch = { ...DEFAULT_FRAME, fit: 'stretch' as const };
		expect(dragFrame(stretch, -320, 90, box, wide)).toEqual({ x: 50, y: 50 });
		expect(dragFrame({ ...stretch, zoom: 2 }, -320, 0, box, wide)).toEqual({ x: 60, y: 50 });
	});
});
