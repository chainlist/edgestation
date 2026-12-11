import { invoke } from '@tauri-apps/api/core';
import { returnMouseAfterTouch } from '#lib/state/settings.svelte.ts';

/**
 * Runs host command `command` for the first finger or the mouse. `pointerType` is not reliable
 * here. Windows gave a touch to this page as a mouse event in one test. Only the host can tell.
 */
const onPrimary = (command: string) => (event: PointerEvent) => {
	if (event.isPrimary && returnMouseAfterTouch.current) invoke(command).catch(console.error);
};

/**
 * Puts the mouse pointer back after a touch on the Edge moves it there (see
 * apps/desktop/src/cursor), unless Settings > General turns it off. Returns a function that stops
 * this.
 *
 * A web view from `api.webview` is a separate native view, so this page does not see its touches.
 */
export function giveMouseBackAfterTouch(): () => void {
	const landed = onPrimary('cursor_keep');
	const lifted = onPrimary('cursor_return');
	document.addEventListener('pointerdown', landed, true);
	document.addEventListener('pointerup', lifted, true);
	// A page swipe takes the touch from a widget, which cancels it.
	document.addEventListener('pointercancel', lifted, true);
	return () => {
		document.removeEventListener('pointerdown', landed, true);
		document.removeEventListener('pointerup', lifted, true);
		document.removeEventListener('pointercancel', lifted, true);
	};
}
