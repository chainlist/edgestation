import { invoke } from '@tauri-apps/api/core';
import { returnMouseAfterTouch } from '#lib/state/settings.svelte.ts';

/**
 * On Windows, a touch on the Edge moves the mouse pointer there. When a finger lifts, the host
 * puts the pointer back where the mouse left it (see apps/desktop/src/cursor). A pointer that
 * the mouse itself put on the Edge stays. Returns a function that stops this.
 *
 * Widgets live in shadow roots of this page, so their touches reach `document` too. A web view
 * from `api.webview` is a separate native view, so a touch there does not.
 */
export function giveMouseBackAfterTouch(): () => void {
	const lifted = (event: PointerEvent) => {
		if (event.pointerType !== 'touch' || !returnMouseAfterTouch.current) return;
		invoke('cursor_return').catch(console.error);
	};
	document.addEventListener('pointerup', lifted, true);
	// A two-finger swipe takes the touches from a widget, which cancels them.
	document.addEventListener('pointercancel', lifted, true);
	return () => {
		document.removeEventListener('pointerup', lifted, true);
		document.removeEventListener('pointercancel', lifted, true);
	};
}
