import { quintOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import type { TransitionConfig } from 'svelte/transition';
import type { PageDirection, PageTransition } from '#lib/state/settings.svelte.ts';

/** The time in ms for a page to turn, as in PageCarousel. */
const TURN_MS = 250;

export interface TurnPage {
	/** The side of the page that turns in: 1 if it comes after the page before, -1 if before. */
	side: number;
	/** How the screen turns its pages, from the page settings of the Edge or Ambient. */
	direction: PageDirection;
	transition: PageTransition;
	/** The space in pixels between the two pages while they pass. */
	gap?: number;
}

/**
 * A Svelte transition that turns from one page to another as PageCarousel does, for a copy of a
 * page or for a part that the carousel does not hold, such as closed Ambient. The pages lie in one
 * cell, which is the parent element. In slide mode, the page that turns in comes along the swipe
 * axis from `side`, and the old page leaves the other way: give the old page `-side`. A page that
 * still slides in leaves from its current position. In fade mode, the old page fades out in place
 * while the new page fades in.
 */
export function turnPage(
	node: HTMLElement,
	{ side, direction, transition, gap = 0 }: TurnPage,
	{ direction: way }: { direction: 'in' | 'out' | 'both' }
): TransitionConfig {
	const duration = prefersReducedMotion.current ? 0 : TURN_MS;
	if (transition === 'fade') {
		return { duration, easing: quintOut, css: (t) => `opacity: ${t}` };
	}
	const vertical = direction === 'vertical';
	const cell = node.parentElement!.getBoundingClientRect();
	const box = node.getBoundingClientRect();
	const from = way === 'in' ? 0 : vertical ? box.top - cell.top : box.left - cell.left;
	const to = side * ((vertical ? cell.height : cell.width) + gap);
	return {
		duration,
		easing: quintOut,
		css: (_, u) => {
			const at = from + u * (to - from);
			return `translate: ${vertical ? `0 ${at}px` : `${at}px 0`}`;
		}
	};
}
