<script lang="ts">
	import { untrack } from 'svelte';
	import { MediaQuery, type SvelteSet } from 'svelte/reactivity';
	import { devicePixelRatio, innerHeight, innerWidth } from 'svelte/reactivity/window';
	import { type BackdropFrame, GlassRenderer, type GlassShape } from '#lib/glass/renderer.ts';
	import type { GlassTone } from '#lib/glass/tone.ts';
	import { onBackdrop, setBackdropInterval } from '#lib/tauri/backdrop.ts';

	let {
		cards,
		live,
		interval,
		tone,
		onfail
	}: {
		cards: SvelteSet<HTMLElement>;
		live: boolean;
		/** Milliseconds between two reads of the screen. */
		interval: number;
		tone: GlassTone;
		onfail: () => void;
	} = $props();

	const solid = new MediaQuery('prefers-reduced-transparency: reduce');
	const TONES: Record<GlassTone, number> = { dark: 0, light: 1 };
	/** A part of half the shorter side of a card. A fixed rim bends only a thin edge of a big card. */
	const RIM = 0.3;

	let canvas: HTMLCanvasElement;
	let redraw = $state.raw<(moved?: boolean) => void>();
	let receive = $state.raw<(frame: BackdropFrame) => void>();

	function opacityOf(card: HTMLElement, host: HTMLElement): number {
		let opacity = 1;
		for (let node: HTMLElement | null = card; node && node !== host; node = node.parentElement) {
			opacity *= Number(getComputedStyle(node).opacity);
		}
		return opacity;
	}

	function shapesOf(host: HTMLElement): GlassShape[] {
		const shapes: GlassShape[] = [];
		for (const card of cards) {
			const style = getComputedStyle(card);
			if (style.visibility === 'hidden') continue;
			const rect = card.getBoundingClientRect();
			const outside =
				rect.right <= 0 ||
				rect.bottom <= 0 ||
				rect.left >= window.innerWidth ||
				rect.top >= window.innerHeight;
			if (outside) continue;
			const opacity = opacityOf(card, host);
			if (opacity <= 0) continue;
			shapes.push({
				x: rect.x,
				y: rect.y,
				width: rect.width,
				height: rect.height,
				radius: parseFloat(style.borderTopLeftRadius) || 0,
				ear: 0,
				shadow: 0,
				rim: (RIM * Math.min(rect.width, rect.height)) / 2,
				opacity
			});
		}
		return shapes;
	}

	const moving = (host: HTMLElement) =>
		host
			.getAnimations({ subtree: true })
			.some((animation) => animation instanceof CSSTransition && animation.playState === 'running');

	$effect(() => {
		const host = canvas.parentElement!;
		let renderer: GlassRenderer;
		try {
			renderer = new GlassRenderer(canvas);
		} catch (error) {
			console.error(error);
			onfail();
			return;
		}
		let frameId = 0;
		// Reading the place of each card costs more than the drawing, so a new picture alone draws
		// the cards where they were.
		let moved = true;
		let shapes: GlassShape[] = [];
		const draw = () => {
			frameId = 0;
			if (moved) shapes = shapesOf(host);
			moved = false;
			const view = {
				width: window.innerWidth,
				height: window.innerHeight,
				dpr: window.devicePixelRatio
			};
			renderer.render(shapes, view, { solid: solid.current, tone: TONES[tone] });
			if (moving(host)) schedule();
		};
		const schedule = (move = true) => {
			moved ||= move;
			frameId ||= requestAnimationFrame(draw);
		};
		// A swipe moves the pages with their style, and a page change starts a transition.
		const styles = new MutationObserver(() => schedule());
		styles.observe(host, { subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
		const started = () => schedule();
		host.addEventListener('transitionrun', started);
		const lost = (event: Event) => {
			event.preventDefault();
			onfail();
		};
		canvas.addEventListener('webglcontextlost', lost);
		redraw = schedule;
		receive = (frame) => {
			renderer.setBackdrop(frame);
			schedule(false);
		};
		return () => {
			redraw = undefined;
			receive = undefined;
			styles.disconnect();
			host.removeEventListener('transitionrun', started);
			canvas.removeEventListener('webglcontextlost', lost);
			cancelAnimationFrame(frameId);
			renderer.dispose();
		};
	});

	$effect(() => {
		const observer = new ResizeObserver(() => redraw?.());
		for (const card of cards) observer.observe(card);
		redraw?.();
		return () => observer.disconnect();
	});

	$effect(() => {
		void [innerWidth.current, innerHeight.current, devicePixelRatio.current, solid.current, tone];
		redraw?.();
	});

	$effect(() => {
		const take = receive;
		if (!live || !take) return;
		return onBackdrop(
			untrack(() => interval),
			take
		);
	});

	$effect(() => {
		if (live && receive) setBackdropInterval(interval);
	});
</script>

<canvas bind:this={canvas} class="glass" aria-hidden="true"></canvas>

<style>
	.glass {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
