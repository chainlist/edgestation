import type { BackdropFrame, GlassShape, GlassView } from './renderer.ts';

/**
 * The tone of the glass and of what it shows: `dark` is smoky glass with light text, `light` is
 * milky glass with dark text.
 */
export type GlassTone = 'dark' | 'light';

/**
 * Over a backdrop brighter than `toLight`, dark glass turns light. Under `toDark`, light glass
 * turns dark. The gap between them keeps the tone from flickering over a backdrop in between.
 */
const SWITCH = { toLight: 0.6, toDark: 0.45 } as const;

/** The step between the pixels that `brightnessBehind` reads, in pixels of the picture. */
const STEP = 2;

/**
 * The mean brightness, from 0 to 1, of the picture behind the rectangle of `shape`. The picture
 * covers the whole view. Undefined when the shape is outside the picture.
 */
export function brightnessBehind(
	frame: BackdropFrame,
	shape: Pick<GlassShape, 'x' | 'y' | 'width' | 'height'>,
	view: Pick<GlassView, 'width' | 'height'>
): number | undefined {
	const { width, height, pixels } = frame;
	const scaleX = width / view.width;
	const scaleY = height / view.height;
	const left = Math.max(0, Math.floor(shape.x * scaleX));
	const top = Math.max(0, Math.floor(shape.y * scaleY));
	const right = Math.min(width, Math.ceil((shape.x + shape.width) * scaleX));
	const bottom = Math.min(height, Math.ceil((shape.y + shape.height) * scaleY));
	const [r, b] = frame.order === 'bgra' ? [2, 0] : [0, 2];
	let sum = 0;
	let count = 0;
	for (let y = top; y < bottom; y += STEP) {
		for (let x = left; x < right; x += STEP) {
			const at = (y * width + x) * 4;
			sum += 0.2126 * pixels[at + r] + 0.7152 * pixels[at + 1] + 0.0722 * pixels[at + b];
			count++;
		}
	}
	return count ? sum / count / 255 : undefined;
}

/** The tone of the glass over a backdrop of `brightness`, when it has `current` now. */
export function toneFor(current: GlassTone, brightness: number): GlassTone {
	if (current === 'dark') return brightness > SWITCH.toLight ? 'light' : 'dark';
	return brightness < SWITCH.toDark ? 'dark' : 'light';
}
