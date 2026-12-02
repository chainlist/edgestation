import type { GridSize, Page } from './types';

/** The size for a widget whose manifest gives no size. */
export const DEFAULT_WIDGET_SIZE = { w: 2, h: 1 };

/** The size of a widget when it is added to a page. */
export const widgetSize = (widget: { size?: { w: number; h: number } }) =>
	widget.size ?? DEFAULT_WIDGET_SIZE;

/** The grid of a new Edge page. */
export const NEW_EDGE_GRID: GridSize = { cols: 8, rows: 2 };
/** The grid of a new Ambient page. Open Ambient is wide and low (see `AMBIENT_OPEN`). */
export const NEW_AMBIENT_GRID: GridSize = { cols: 3, rows: 1 };

export const DEFAULT_PAGES: Page[] = [
	{
		id: 'home',
		name: 'Home',
		cols: 8,
		rows: 2,
		items: [{ id: 'clock', widget: 'clock', x: 0, y: 0, w: 2, h: 1 }]
	}
];

/** The first Ambient page. Closed, it shows the time. Open, it shows the clock and the media. */
export const DEFAULT_AMBIENT_PAGES: Page[] = [
	{
		id: 'ambient-home',
		name: 'Home',
		cols: 3,
		rows: 1,
		items: [
			{ id: 'ambient-clock', widget: 'clock', x: 0, y: 0, w: 1, h: 1 },
			{ id: 'ambient-media', widget: 'media', x: 1, y: 0, w: 2, h: 1 }
		],
		closed: { id: 'ambient-closed', widget: 'clock', x: 0, y: 0, w: 1, h: 1 }
	}
];
