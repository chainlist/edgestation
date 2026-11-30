import { clamp } from '#lib/clamp.ts';

interface Size {
	width: number;
	height: number;
}

/**
 * How the background image or video fills the Edge. `fill` crops it, `fit` shows all of it with
 * bars, and `stretch` changes its shape to the shape of the Edge.
 */
export type BackgroundFit = 'fill' | 'fit' | 'stretch';

/**
 * Where the background sits on the Edge. `x` and `y` go from 0 (left, top) to 100 (right,
 * bottom) and choose the part that shows. `zoom` goes from 1 to `MAX_ZOOM`.
 */
export interface BackgroundFrame {
	fit: BackgroundFit;
	x: number;
	y: number;
	zoom: number;
}

/** The frame of a new image or video: centered, cropped, not zoomed. */
export const DEFAULT_FRAME: BackgroundFrame = { fit: 'fill', x: 50, y: 50, zoom: 1 };

/** The largest zoom. A new image is kept large enough to stay sharp up to it. */
export const MAX_ZOOM = 2;

/** The size of `media` drawn in `box` with `fit`, before the zoom. */
function fittedSize(media: Size, box: Size, fit: BackgroundFit): Size {
	if (fit === 'stretch') return box;
	const pick = fit === 'fill' ? Math.max : Math.min;
	const scale = pick(box.width / media.width, box.height / media.height);
	return { width: media.width * scale, height: media.height * scale };
}

/**
 * Returns the position of `frame` after a drag of `dx`, `dy` pixels on `box`, which shows
 * `media`. The media follows the pointer. On an axis where it has the size of the box, it does
 * not move.
 */
export function dragFrame(
	frame: BackgroundFrame,
	dx: number,
	dy: number,
	box: Size,
	media: Size
): Pick<BackgroundFrame, 'x' | 'y'> {
	const size = fittedSize(media, box, frame.fit);
	// The left edge of the media is at -x / 100 * spare, with spare the part that goes past the
	// box. A negative spare is the bars of `fit`. The zoom keeps this, because it scales around
	// the same point (see EdgeBackground).
	const move = (position: number, delta: number, spare: number) =>
		Math.abs(spare) < 1 ? position : clamp(position - (delta / spare) * 100, 0, 100);
	return {
		x: move(frame.x, dx, size.width * frame.zoom - box.width),
		y: move(frame.y, dy, size.height * frame.zoom - box.height)
	};
}

/**
 * The blur radius at full blur, in hundredths of the shorter side of the screen. In a size
 * container, such as the preview in settings, this is `cqmin`. Outside one, as in the Edge
 * window, it is the `vmin` of the viewport. Thus a preview of any size blurs like the Edge.
 */
const MAX_BLUR = 5;

/** The blur radius in `cqmin` for a blur setting from 0 (sharp) to 1. */
export const blurRadius = (blur: number) => clamp(blur, 0, 1) * MAX_BLUR;

/**
 * The CSS variables for the widget cards on the Edge (see WidgetSlot). `opacity` is how much the
 * card color covers what is behind it. `blur` is how blurred that content is. Both go from 0 to 1.
 * With no blur there is no backdrop filter, so opaque or sharp cards cost nothing more.
 */
export function widgetGlassVars(opacity: number, blur: number): Record<string, string> {
	const radius = blurRadius(blur);
	return {
		'--widget-opacity': `${Math.round(clamp(opacity, 0, 1) * 100)}%`,
		'--widget-backdrop': radius > 0 ? `blur(${radius}cqmin)` : 'none'
	};
}

/** `widgetGlassVars` as the value of a `style` attribute. */
export const widgetGlassStyle = (opacity: number, blur: number) =>
	Object.entries(widgetGlassVars(opacity, blur))
		.map(([name, value]) => `${name}:${value}`)
		.join(';');

/**
 * Scales `image` down until it just covers `screen` pixel for pixel, as the background covers the
 * Edge (`object-fit: cover`). A smaller image looks enlarged on the Edge. A larger image only
 * makes the settings file bigger. The image never scales up.
 */
export function coverSize(image: Size, screen: Size): Size {
	const scale = Math.min(1, Math.max(screen.width / image.width, screen.height / image.height));
	return { width: Math.round(image.width * scale), height: Math.round(image.height * scale) };
}

/**
 * Reads an image file into a WebP data URL for the Edge background. The image scales down to
 * cover `screen`, the size in pixels of the Edge monitor, at `MAX_ZOOM`. An animated image keeps
 * only its first frame. On a larger display later, the image looks enlarged, so the user must
 * pick it agian.
 */
export async function readBackground(file: File, screen: Size): Promise<string> {
	const url = URL.createObjectURL(file);
	try {
		const image = new Image();
		image.src = url;
		await image.decode();
		if (!image.naturalWidth || !image.naturalHeight) throw new Error('The image has no size');

		const { width, height } = coverSize(
			{ width: image.naturalWidth, height: image.naturalHeight },
			{ width: screen.width * MAX_ZOOM, height: screen.height * MAX_ZOOM }
		);
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const context = canvas.getContext('2d');
		if (!context) throw new Error('No canvas to scale the image');
		context.imageSmoothingQuality = 'high';
		context.drawImage(image, 0, 0, width, height);
		return canvas.toDataURL('image/webp', 0.9);
	} finally {
		URL.revokeObjectURL(url);
	}
}
