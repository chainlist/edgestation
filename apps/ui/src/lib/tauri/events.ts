import { emitTo, listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import type { BannedWidget } from '#lib/widgets/types.ts';

const EDGE = 'edge';
const AMBIENT = 'ambient';
const RELOAD = 'widgets:reload';
const SHOW_PAGE = 'pages:show';

/**
 * Returns the function that stops the listener of `listening`. Tauri starts a listener
 * asynchronously, so the function also works before it has started.
 */
export const cleanupOf =
	(listening: Promise<UnlistenFn | undefined>): (() => void) =>
	() =>
		void listening.then((off) => off?.());

/**
 * Asks the windows that show widgets, the Edge and Ambient, to reload, for example after a change
 * to widget files on disk. Ambient has no window while it is off, and then nothing gets the event.
 */
export const reloadWidgetWindows = async () => {
	await Promise.all([EDGE, AMBIENT].map((label) => emitTo(label, RELOAD)));
};

/**
 * Receives `reloadWidgetWindows` in the Edge or the Ambient window. Returns the function that stops
 * the listener.
 */
export const onReloadRequest = (fn: () => void) =>
	cleanupOf(getCurrentWebviewWindow().listen(RELOAD, fn));

/** Asks the Edge window to turn to the page `id`, for example the page tab picked in Settings. */
export const showPageOnEdge = (id: string) => emitTo(EDGE, SHOW_PAGE, id);

/**
 * Asks Ambient to turn to its page `id`, as `showPageOnEdge` does for the Edge. Ambient has no
 * window while it is off, and then nothing gets the event.
 */
export const showPageOnAmbient = (id: string) => emitTo(AMBIENT, SHOW_PAGE, id);

/**
 * Receives `showPageOnEdge` in the Edge window, or `showPageOnAmbient` in the Ambient window.
 * Returns the function that stops the listener.
 */
export const onShowPageRequest = (fn: (id: string) => void) =>
	cleanupOf(getCurrentWebviewWindow().listen<string>(SHOW_PAGE, (event) => fn(event.payload)));

/**
 * Calls `fn` with the ids of the widgets that the marketplace installed, updated or removed. The
 * host sends this event to all windows. Returns the function that stops the listener.
 */
export const onWidgetsChanged = (fn: (ids: string[]) => void) =>
	cleanupOf(listen<string[]>('widgets:changed', (event) => fn(event.payload)));

/**
 * Calls `fn` with the path of a settings page, when the host asks the open settings window to show
 * it (see `openSettings`). Returns the function that stops the listener.
 */
export const onSettingsNavigate = (fn: (path: string) => void) =>
	cleanupOf(
		getCurrentWebviewWindow().listen<string>('settings:navigate', (event) => fn(event.payload))
	);

/**
 * Calls `fn` with the banned widgets that a marketplace read in Settings removed. Returns the
 * function that stops the listener.
 */
export const onWidgetsBanned = (fn: (widgets: BannedWidget[]) => void) =>
	cleanupOf(listen<BannedWidget[]>('widgets:banned', (event) => fn(event.payload)));
