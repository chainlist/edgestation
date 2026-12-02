import { Channel, invoke } from '@tauri-apps/api/core';
import type { BackdropFrame } from '#lib/glass/renderer.ts';

/**
 * Calls `handler` with each picture of what is behind the Ambient window (Rust `backdrop/`), for
 * its liquid glass. While it runs, Ambient does not show in screenshots or screen sharing. Returns
 * the function that stops it. Call it from the Ambient page.
 */
export function onBackdrop(handler: (frame: BackdropFrame) => void): () => void {
	let active = true;
	const channel = new Channel<ArrayBuffer>((buffer) => {
		if (!active) return;
		// The width and the height (u32, little-endian), then the BGRA pixels, top row first.
		const header = new DataView(buffer, 0, 8);
		handler({
			width: header.getUint32(0, true),
			height: header.getUint32(4, true),
			pixels: new Uint8Array(buffer, 8),
			order: 'bgra'
		});
	});
	invoke('ambient_backdrop', { channel }).catch(console.error);
	return () => {
		active = false;
		invoke('ambient_backdrop_stop').catch(console.error);
	};
}
