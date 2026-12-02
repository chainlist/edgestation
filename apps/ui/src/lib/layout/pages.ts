import { clampRect, findSpot, isFree } from './grid';
import type { GridSize, Page, Placement, Rect } from './types';
import { newId, removeIn } from '#lib/lists.ts';

/** An empty page with a grid of the `grid` size. */
export const createPage = (name: string, { cols, rows }: GridSize): Page => ({
	id: newId(),
	name,
	cols,
	rows,
	items: []
});

/** The placements of `page`: its closed widget first, if it has one, then its grid widgets. */
export const placementsOf = (page: Page) =>
	page.closed ? [page.closed, ...page.items] : page.items;

/** True if `page` shows widget `widget`, on its grid or as its closed widget. */
export const showsWidget = (page: Page, widget: string) =>
	placementsOf(page).some((item) => item.widget === widget);

/** Changes each placment of `page` with `fn`, the closed widget too. */
const mapPlacements = (page: Page, fn: (item: Placement) => Placement): Page => ({
	...page,
	items: page.items.map(fn),
	...(page.closed && { closed: fn(page.closed) })
});

/** Changes placement `id` of `page` with `fn`. It can be the closed widget. */
const updatePlacement = (page: Page, id: string, fn: (item: Placement) => Placement) =>
	mapPlacements(page, (item) => (item.id === id ? fn(item) : item));

/** Changes the grid size and moves the widgets back inside the grid. */
export const resizePage = (page: Page, cols: number, rows: number): Page => ({
	...page,
	cols,
	rows,
	items: page.items.map((item) => ({ ...item, ...clampRect({ cols, rows }, item) }))
});

/**
 * A new placement of `widget` at the spot that suits its size best (see `findSpot`). The spot can
 * cover other placements when the page has no free space for it. Then it must wait (see
 * `placeWaiting`).
 */
export const newPlacement = (
	page: Page,
	widget: string,
	size: { w: number; h: number }
): Placement => ({ id: newId(), widget, ...findSpot(page, page.items, size.w, size.h) });

/**
 * Saves on `page` each of the `waiting` placements that fits, in order. A placement fits if it
 * covers no cell of the placments on the page. The others keep waiting, moved inside the grid.
 * If none fits, the page is the same object.
 */
export function placeWaiting(page: Page, waiting: Placement[]) {
	const items = [...page.items];
	const left: Placement[] = [];
	for (const item of waiting) {
		const placed = { ...item, ...clampRect(page, item) };
		if (isFree(items, placed)) items.push(placed);
		else left.push(placed);
	}
	return { page: left.length < waiting.length ? { ...page, items } : page, waiting: left };
}

/** Moves placements by id to new spots, for example after a swap. Keeps them inside the grid. */
export const movePlacements = (page: Page, rects: Record<string, Rect>): Page => ({
	...page,
	items: page.items.map((item): Placement => {
		const rect = rects[item.id];
		return rect ? { ...item, ...clampRect(page, rect) } : item;
	})
});

export const setPlacementSetting = (page: Page, id: string, key: string, value: string) =>
	updatePlacement(page, id, (item) => ({ ...item, settings: { ...item.settings, [key]: value } }));

/** Sets the profile for the web views of the placement. Use `undefined` for Default. */
export const setPlacementProfile = (page: Page, id: string, profile: string | undefined) =>
	updatePlacement(page, id, (item) => ({ ...item, profile }));

/**
 * Sets the widget that closed Ambient shows on `page`, or no widget for `undefined`. A new widget
 * gets a new placement id, so it starts with its default settings. The same widget again changes
 * nothing.
 */
export function setClosedWidget(page: Page, widget: string | undefined): Page {
	if (page.closed?.widget === widget) return page;
	return { ...page, closed: widget ? { id: newId(), widget, x: 0, y: 0, w: 1, h: 1 } : undefined };
}

/**
 * Finds the placements of `widgets` (web view widgets) that use profile `profile`, or Default for
 * `undefined`. Each comes with its page. The order is page order, then the closed widget, then top
 * to bottom and left to rigth.
 */
export const profileUsers = (pages: Page[], profile: string | undefined, widgets: Set<string>) =>
	pages.flatMap((page) =>
		placementsOf({ ...page, items: [...page.items].sort((a, b) => a.y - b.y || a.x - b.x) })
			.filter((item) => item.profile === profile && widgets.has(item.widget))
			.map((item) => ({ page, item }))
	);

export const leaveProfile = (pages: Page[], profile: string): Page[] =>
	pages.map((page) =>
		mapPlacements(page, (item) =>
			item.profile === profile ? { ...item, profile: undefined } : item
		)
	);

export const removePlacement = (page: Page, id: string): Page => ({
	...page,
	items: removeIn(page.items, id)
});

/** Removes case and accents, so that "ete" finds "Été". */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Finds the indexes of the pages whose name holds `query`, without regard to case and accents.
 * First come the names where the query starts the name or a word, then the other names, in page
 * order. An empty query finds all pages.
 */
export function findPages(pages: Page[], query: string): number[] {
	const q = fold(query.trim());
	const starts: number[] = [];
	const inside: number[] = [];
	pages.forEach((page, i) => {
		const name = fold(page.name);
		if (name.startsWith(q) || name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(q))) {
			starts.push(i);
		} else if (name.includes(q)) {
			inside.push(i);
		}
	});
	return [...starts, ...inside];
}
