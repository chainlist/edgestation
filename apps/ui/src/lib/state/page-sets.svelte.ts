import LayoutGrid from '@lucide/svelte/icons/layout-grid';
import PanelTop from '@lucide/svelte/icons/panel-top';
import { createContext } from 'svelte';
import { NEW_AMBIENT_GRID, NEW_EDGE_GRID } from '#lib/layout/defaults.ts';
import { AMBIENT } from '#lib/layout/ambient.ts';
import { showsWidget } from '#lib/layout/pages.ts';
import type { GridSize, Page, Placement } from '#lib/layout/types.ts';
import { WINDOWS } from '#lib/platform.ts';
import { showPageOnAmbient, showPageOnEdge } from '#lib/tauri/events.ts';
import { edgeScreen } from './edge-screen.svelte';
import { pageActions, type PageActions } from './page-actions';
import type { Persisted } from './persisted.svelte';
import {
	ambientPageDirection,
	ambientPages,
	ambientPageTransition,
	pageDirection,
	pages,
	pageTransition,
	type PageDirection,
	type PageTransition
} from './settings.svelte';

/**
 * The pages of one screen: the Edge or Ambient. The page list and the page editor in Settings
 * work on the set that `setPageSet` gives them.
 */
export interface PageSet extends PageActions {
	/** The name of the screen in a sentence, such as "Changes show on the Edge". */
	name: string;
	/** The icon of it's pages, in the sidebar and on the page badges. */
	icon: typeof LayoutGrid;
	/** The page list in Settings. The editor of page `id` is at `${href}/${id}`. */
	href: string;
	pages: Persisted<Page[]>;
	/** The grid size of a new page. */
	grid: GridSize;
	/**
	 * The widgets that the user added to a page but that do not fit on it yet, by page id. The page
	 * editor shows them in red. They are not saved, so the screen does not show them. They stay
	 * while the settings window is open. Change them with `editWaiting`.
	 */
	waiting: Record<string, Placement[]>;
	/**
	 * The page whose tab is open on the page list. It is the last tab picked, or the last page
	 * opened in the editor, so the user comes back to it. It stays while the settings window is
	 * open.
	 */
	shown: { id?: string };
	/** The shape of the screen. `aspect` is its width divided by its height. */
	screen: { readonly aspect: number };
	/** How the screen turns its pages. The preview on the page list turns the same way. */
	direction: { readonly current: PageDirection };
	transition: { readonly current: PageTransition };
	/**
	 * True for Ambient: each page also has the one widget of closed Ambient (see `Page.closed`),
	 * and Settings draws the pages in copies of Ambient, open and closed.
	 */
	closed: boolean;
	/** Turns the screen to page `id` when the user picks its tab, so the user sees it there. */
	show: (id: string) => void;
}

function pageSet(config: Omit<PageSet, keyof PageActions | 'waiting' | 'shown'>): PageSet {
	const waiting = $state<Record<string, Placement[]>>({});
	const shown = $state<{ id?: string }>({});
	return { ...config, waiting, shown, ...pageActions(config.pages, waiting, config.grid) };
}

export const edgePageSet = pageSet({
	name: 'the Edge',
	icon: LayoutGrid,
	href: '/settings/pages',
	pages,
	grid: NEW_EDGE_GRID,
	screen: edgeScreen,
	direction: pageDirection,
	transition: pageTransition,
	closed: false,
	show: (id) => void showPageOnEdge(id).catch(console.error)
});

export const ambientPageSet = pageSet({
	name: 'Ambient',
	icon: PanelTop,
	href: '/settings/ambient/pages',
	pages: ambientPages,
	grid: NEW_AMBIENT_GRID,
	screen: { aspect: AMBIENT.open.width / AMBIENT.open.height },
	direction: ambientPageDirection,
	transition: ambientPageTransition,
	closed: true,
	// Closed, Ambient shows the closed widget of the page.
	show: (id) => void showPageOnAmbient(id).catch(console.error)
});

/** The page sets that Settings shows. Only Windows has Ambient. */
export const pageSets = WINDOWS ? [edgePageSet, ambientPageSet] : [edgePageSet];

/**
 * The page sets that show widget `id`, each with the pages that show it, in page order. A page
 * shows it on its grid or as its closed widget.
 */
export const pagesShowing = (id: string) =>
	pageSets.flatMap((set) => {
		const shown = set.pages.current.filter((page) => showsWidget(page, id));
		return shown.length ? [{ set, pages: shown }] : [];
	});

/** The page set of the page list and the page editor. Each set has a layout that sets it. */
export const [getPageSet, setPageSet] = createContext<PageSet>();
