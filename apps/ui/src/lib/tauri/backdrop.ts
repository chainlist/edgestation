import { Channel, invoke } from '@tauri-apps/api/core';
import type { BackdropFrame } from '#lib/glass/renderer.ts';

/** While it runs, the window does not show in screenshots or screen sharing. */
export function onBackdrop(ms: number, handler: (frame: BackdropFrame) => void): () => void {
	let active = true;
	const channel = new Channel<ArrayBuffer>((buffer) => {
		if (!active) return;
		const header = new DataView(buffer, 0, 8);
		handler({
			width: header.getUint32(0, true),
			height: header.getUint32(4, true),
			pixels: new Uint8Array(buffer, 8),
			order: 'bgra'
		});
	});
	invoke('glass_backdrop', { channel, ms }).catch(console.error);
	return () => {
		active = false;
		invoke('glass_backdrop_stop').catch(console.error);
	};
}

export function setBackdropInterval(ms: number): void {
	invoke('glass_backdrop_interval', { ms }).catch(console.error);
}
