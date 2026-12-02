import { invoke } from '@tauri-apps/api/core';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import type { ThemeMode } from '#lib/theme/types.ts';

/** The `--background` of layout.css in each mode. Rust uses the same colors for a new window. */
const BACKGROUND: Record<ThemeMode, string> = { dark: '#0a0a0a', light: '#ffffff' };

/**
 * Gives the window the background color of the page. The window shows its own color before the
 * page draws and while it resizes or reloads. That color is white by default. The identify boxes
 * and Ambient keep thier transparent window. With `seeThrough`, the Edge window has no color and
 * shows the desktop where its page draws nothing (Rust `edge_see_through`). The other windows
 * ignore it.
 */
export async function setWindowBackground(mode: ThemeMode, seeThrough: boolean) {
	const win = getCurrentWebviewWindow();
	if (win.label.startsWith('identify-') || win.label === 'ambient') return;
	const clear = seeThrough && win.label === 'edge';
	if (win.label === 'edge') await invoke('edge_see_through', { on: clear });
	await win.setBackgroundColor(clear ? [0, 0, 0, 0] : BACKGROUND[mode]);
}
