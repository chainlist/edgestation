/**
 * The shape of Ambient in CSS pixels. The Ambient page draws it on the main screen, and Settings
 * draws small copies of it. Open, an Ambient page fills it. The Ambient window (Rust
 * `app_windows/ambient.rs`) is 600 x 170: open Ambient, and the two inward curves (`ear`) that
 * join it to the top edge, one on each side.
 */
export const AMBIENT = {
	open: { width: 576, height: 170, radius: 24 },
	closed: { width: 200, height: 38, radius: 14 },
	/** The radius of the inward curves. They sit outside the shape. */
	ear: 12,
	/** The space around the widgets of an open page, and between them (see GridPage). */
	gap: 12
} as const;
