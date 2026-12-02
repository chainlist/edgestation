import { describe, expect, it } from 'vitest';
import type { Page, Placement } from '#lib/layout/types.ts';
import { pageActions } from './page-actions';

const clock = (id: string, x: number): Placement => ({ id, widget: 'clock', x, y: 0, w: 1, h: 1 });

/** Actions on one page of 2 × 1 cells with a clock on the left. `saves` counts the saves. */
function setup() {
	let current: Page[] = [{ id: 'p', name: 'Home', cols: 2, rows: 1, items: [clock('a', 0)] }];
	const store = {
		saves: 0,
		ready: Promise.resolve(),
		get current() {
			return current;
		},
		set current(next: Page[]) {
			current = next;
			store.saves++;
		}
	};
	const waiting: Record<string, Placement[]> = {};
	return { store, waiting, actions: pageActions(store, waiting, { cols: 3, rows: 1 }) };
}

describe('pageActions', () => {
	it('adds a numbered page with the grid of the set', () => {
		const { store, actions } = setup();
		const id = actions.addPage();
		expect(store.current[1]).toMatchObject({ id, name: 'Page 2', cols: 3, rows: 1, items: [] });
	});
	it('saves a waiting widget that fits, and keeps one that does not', () => {
		const { store, waiting, actions } = setup();
		actions.editWaiting('p', () => [clock('b', 0), clock('c', 1)]);
		expect(store.current[0].items.map((item) => item.id)).toEqual(['a', 'c']);
		expect(waiting.p.map((item) => item.id)).toEqual(['b']);
	});
	it('does not save a page that does not change', () => {
		const { store, actions } = setup();
		actions.editPage('p', (page) => page);
		actions.editPage('other', (page) => ({ ...page, name: 'Other' }));
		expect(store.saves).toBe(0);
	});
	it('moves and removes pages', () => {
		const { store, actions } = setup();
		const id = actions.addPage();
		actions.movePage(id, -1);
		expect(store.current.map((page) => page.id)).toEqual([id, 'p']);
		actions.removePage('p');
		expect(store.current.map((page) => page.id)).toEqual([id]);
	});
});
