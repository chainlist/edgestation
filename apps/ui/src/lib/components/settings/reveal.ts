import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import { slide, type TransitionConfig } from 'svelte/transition';

/**
 * For a row that comes with a setting: it opens like a drawer and fades in, and goes the same way.
 * The line above it grows and shrinks with it. Put it on an element around the row.
 */
export function reveal(node: Element): TransitionConfig {
	const drawer = slide(node, {
		duration: prefersReducedMotion.current ? 0 : 250,
		easing: cubicOut
	});
	return { ...drawer, css: (t, u) => `${drawer.css?.(t, u) ?? ''};opacity:${t}` };
}
