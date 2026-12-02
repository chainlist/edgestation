import { invoke } from '@tauri-apps/api/core';

/** Turns Ambient on or off. The host saves the choice in `ambientOn` and opens or closes it. */
export const switchAmbient = (on: boolean) => invoke<void>('ambient_switch', { on });

/** Shows or hides the Ambient window without taking the focus. Call it from the Ambient page. */
export const setAmbientVisible = (visible: boolean) => invoke<void>('ambient_visible', { visible });

/**
 * Clips the Ambient window to `rect`, in CSS pixels. Outside it the window draws nothing, and the
 * pointer goes to the windows below. Call it from the Ambient page.
 */
export const clipAmbient = ({ x, y, width, height }: DOMRectInit) =>
	invoke<void>('ambient_clip', { x, y, width, height });
