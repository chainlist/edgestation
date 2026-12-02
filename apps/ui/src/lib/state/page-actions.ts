import { createPage, placeWaiting } from '#lib/layout/pages.ts';
import { moveIn, removeIn, updateIn } from '#lib/lists.ts';
import type { GridSize, Page, Placement } from '#lib/layout/types.ts';
import type { Persisted } from './persisted.svelte';

export interface PageActions {
	/** Changes page `id`. The waiting widgets that fit after the change go on the page. */
	editPage(id: string, fn: (page: Page) => Page): void;
	/** Changes the widgets that wait for space on page `id`. The ones that fit go on the page. */
	editWaiting(id: string, fn: (items: Placement[]) => Placement[]): void;
	/** Adds an empty page after the last page. Returns its id. */
	addPage(): string;
	removePage(id: string): void;
	/** Moves page `id` by `delta` positions. */
	movePage(id: string, delta: number): void;
}

/**
 * The actions on the pages in `pages`. `waiting` holds the widgets that wait for space, by page
 * id. A new page gets a grid of the `grid` size.
 */
export function pageActions(
	pages: Persisted<Page[]>,
	waiting: Record<string, Placement[]>,
	grid: GridSize
): PageActions {
	/**
	 * Changes page `id` and the widgets that wait for space on it. The waiting widgets that fit go
	 * on the page. An unchanged page is not saved, because each save goes to the windows that show
	 * the page.
	 */
	function edit(id: string, fn: (page: Page) => Page, wait: (items: Placement[]) => Placement[]) {
		const page = pages.current.find((p) => p.id === id);
		if (!page) return;
		const next = placeWaiting(fn(page), wait(waiting[id] ?? []));
		waiting[id] = next.waiting;
		if (next.page !== page) pages.current = updateIn(pages.current, id, () => next.page);
	}

	return {
		editPage: (id, fn) => edit(id, fn, (items) => items),
		editWaiting: (id, fn) => edit(id, (page) => page, fn),
		addPage() {
			const page = createPage(`Page ${pages.current.length + 1}`, grid);
			pages.current = [...pages.current, page];
			return page.id;
		},
		removePage(id) {
			pages.current = removeIn(pages.current, id);
		},
		movePage(id, delta) {
			pages.current = moveIn(pages.current, id, delta);
		}
	};
}
