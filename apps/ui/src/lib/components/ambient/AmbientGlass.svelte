<script lang="ts">
	import { untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { MediaQuery } from 'svelte/reactivity';
	import { devicePixelRatio, innerHeight, innerWidth } from 'svelte/reactivity/window';
	import { type BackdropFrame, GlassRenderer, type GlassShape } from '#lib/glass/renderer.ts';
	import { brightnessBehind, type GlassTone, toneFor } from '#lib/glass/tone.ts';
	import { AMBIENT } from '#lib/layout/ambient.ts';
	import type { AmbientGlassTone, AmbientShape } from '#lib/state/settings.svelte.ts';
	import { onBackdrop, setBackdropInterval } from '#lib/tauri/backdrop.ts';

	let {
		target,
		shape,
		toneSetting,
		interval,
		onfail,
		tone = $bindable('dark')
	}: {
		target: HTMLElement;
		shape: AmbientShape;
		toneSetting: AmbientGlassTone;
		/** Milliseconds between two reads of the screen. */
		interval: number;
		onfail: () => void;
		tone?: GlassTone;
	} = $props();

	const { open, closed, pill, ear } = AMBIENT;
	const solid = new MediaQuery('prefers-reduced-transparency: reduce');
	const TONE_MS = 300;

	let canvas: HTMLCanvasElement;
	let redraw = $state.raw<() => void>();

	function shapeOf(rect: DOMRect): GlassShape {
		// 0 closed and 1 open, a little past either end while the shape overshoots.
		const progress = (rect.height - closed.height) / (open.height - closed.height);
		const from = shape === 'pill' ? pill.closedRadius : closed.radius;
		const radius = from + (open.radius - from) * progress;
		return {
			x: rect.x,
			y: rect.y,
			width: rect.width,
			height: rect.height,
			radius: Math.max(0, Math.min(radius, rect.height / 2, rect.width / 2)),
			ear: shape === 'notch' ? ear : 0,
			// The window is clipped close to closed Ambient, so only open Ambient has room for a shadow.
			shadow: Math.min(1, Math.max(0, progress)),
			rim: 20,
			opacity: 1
		};
	}

	$effect(() => {
		let renderer: GlassRenderer;
		try {
			renderer = new GlassRenderer(canvas);
		} catch (error) {
			console.error(error);
			onfail();
			return;
		}
		let frame = 0;
		let picture: BackdropFrame | undefined;
		const setting = untrack(() => toneSetting);
		let current: GlassTone = (tone = setting === 'auto' ? 'dark' : setting);
		let shown = current === 'light' ? 1 : 0;
		let drawnAt = performance.now();
		const draw = () => {
			cancelAnimationFrame(frame);
			frame = 0;
			const now = performance.now();
			const view = {
				width: window.innerWidth,
				height: window.innerHeight,
				dpr: window.devicePixelRatio
			};
			const glass = shapeOf(target.getBoundingClientRect());
			let next = current;
			if (toneSetting !== 'auto') {
				next = toneSetting;
			} else {
				const brightness = picture && brightnessBehind(picture, glass, view);
				if (brightness !== undefined) next = toneFor(current, brightness);
			}
			if (next !== current) current = tone = next;
			const goal = current === 'light' ? 1 : 0;
			// A draw after a long pause moves the tone by one short step only, so it still fades.
			const step = prefersReducedMotion.current ? 1 : Math.min(now - drawnAt, 50) / TONE_MS;
			shown = goal > shown ? Math.min(goal, shown + step) : Math.max(goal, shown - step);
			drawnAt = now;
			renderer.render([glass], view, { solid: solid.current, tone: shown });
			if (shown !== goal) schedule();
		};
		const schedule = () => {
			frame ||= requestAnimationFrame(() => draw());
		};
		// The observer sees each step of the CSS transition, before the frame shows.
		const observer = new ResizeObserver(() => draw());
		observer.observe(target);
		const lost = (event: Event) => {
			event.preventDefault();
			onfail();
		};
		canvas.addEventListener('webglcontextlost', lost);
		const stop = onBackdrop(
			untrack(() => interval),
			(next) => {
				picture = next;
				renderer.setBackdrop(next);
				schedule();
			}
		);
		redraw = schedule;
		return () => {
			redraw = undefined;
			stop();
			observer.disconnect();
			canvas.removeEventListener('webglcontextlost', lost);
			cancelAnimationFrame(frame);
			renderer.dispose();
		};
	});

	$effect(() => {
		if (redraw) setBackdropInterval(interval);
	});

	// The pill moves without a change of size, wich the observer does not see.
	$effect(() => {
		void [
			innerWidth.current,
			innerHeight.current,
			devicePixelRatio.current,
			solid.current,
			shape,
			toneSetting
		];
		redraw?.();
	});
</script>

<canvas bind:this={canvas} class="glass" aria-hidden="true"></canvas>

<style>
	.glass {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
