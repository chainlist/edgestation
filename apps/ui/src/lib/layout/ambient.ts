/**
 * The shape of Ambient in CSS pixels. The Ambient page draws it on the main screen, and Settings
 * draws small copies of it. Open, an Ambient page fills it. The Ambient window (Rust
 * `app_windows/ambient.rs`) is 640 x 210: open Ambient, the two inward curves (`ear`) that join
 * it to the top edge, one on each side, and the `margin` around them.
 */
export const AMBIENT = {
	open: { width: 576, height: 170, radius: 24 },
	closed: { width: 200, height: 38, radius: 14 },
	/** The radius of the inward curves. They sit outside the shape. */
	ear: 12,
	/** The space around the widgets of an open page, and between them (see GridPage). */
	gap: 12,
	/**
	 * The pill shape (Settings > Ambient > Settings > Appearance) does not hang from the top edge:
	 * it floats `gap` below it, with no inward curves, and closed it is round at both ends. Open, it
	 * keeps the size and the corners of open Ambient.
	 */
	pill: { gap: 8, closedRadius: 19 },
	/**
	 * The room in the window beside and below open Ambient and its curves. The pill needs it for
	 * its gap, and liquid glass for its shadow and to grow a little past its open size before it
	 * settles.
	 */
	margin: { side: 20, bottom: 40 }
} as const;
