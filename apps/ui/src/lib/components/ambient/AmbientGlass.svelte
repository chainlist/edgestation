<!--
	The liquid glass of Ambient (Settings > Ambient > Settings > Appearance). A canvas under the
	page draws the glass from pictures of what is behind the window (Rust `backdrop/`), in the shape
	of `target`, and follows that shape as it grows and shrinks. The glass is smoky with light text,
	or milky with dark text, and `tone` tells the page which one it shows.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { MediaQuery } from 'svelte/reactivity';
	import { devicePixelRatio, innerHeight, innerWidth } from 'svelte/reactivity/window';
	import { type BackdropFrame, GlassRenderer, type GlassShape } from '#lib/glass/renderer.ts';
	import { brightnessBehind, type GlassTone, toneFor } from '#lib/glass/tone.ts';
	import { AMBIENT } from '#lib/layout/ambient.ts';
	import type { AmbientGlassTone, AmbientShape } from '#lib/state/settings.svelte.ts';
	import { onBackdrop } from '#lib/tauri/backdrop.ts';

	let {
		target,
		shape,
		toneSetting,
		onfail,
		tone = $bindable('dark')
	}: {
		/** The element with the shape of Ambient. */
		target: HTMLElement;
		/** A notch draws the inward curves that join it to the top edge too. */
		shape: AmbientShape;
		/** With `auto`, the glass turns milky over a bright backdrop, and smoky over a dim one. */
		toneSetting: AmbientGlassTone;
		/** Called when the web view cannot draw the glass. */
		onfail: () => void;
		/** The tone of the glass, for the colors of what Ambient shows on it. */
		tone?: GlassTone;
	} = $props();

	const { open, closed, pill, ear } = AMBIENT;
	const solid = new MediaQuery('prefers-reduced-transparency: reduce');
	/** The time in ms that the glass takes to change its tone. */
	const TONE_MS = 300;

	let canvas: HTMLCanvasElement;
	/** Draws the glass at the next frame, while the renderer lives. */
	let redraw = $state.raw<() => void>();

	function shapeOf(rect: DOMRect): GlassShape {
		// 0 closed and 1 open, a little past either end while the shape overshoots. The corners
		// follow it, as the border radius of the page does with the same timing. The closed pill is
		// round, and the radius never goes past half the height.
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
			shadow: Math.min(1, Math.max(0, progress))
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
		/** The last picture, to pick the tone from. */
		let picture: BackdropFrame | undefined;
		// With the Automatic setting, the glass starts smoky until a picture tells how bright the
		// backdrop is.
		const setting = untrack(() => toneSetting);
		let current: GlassTone = (tone = setting === 'auto' ? 'dark' : setting);
		/** The tone as drawn, from 0 (smoky) to 1 (milky). It follows `current` in `TONE_MS`. */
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
			renderer.render(glass, view, { solid: solid.current, tone: shown });
			if (shown !== goal) schedule();
		};
		const schedule = () => {
			frame ||= requestAnimationFrame(() => draw());
		};
		// The shape grows and shrinks with a CSS transition, and the observer sees each step of it,
		// before the frame shows.
		const observer = new ResizeObserver(() => draw());
		observer.observe(target);
		// After a lost context, the page shows plain Ambient.
		const lost = (event: Event) => {
			event.preventDefault();
			onfail();
		};
		canvas.addEventListener('webglcontextlost', lost);
		const stop = onBackdrop((next) => {
			picture = next;
			renderer.setBackdrop(next);
			schedule();
		});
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

	// The size of the view, its pixel ratio, the transparency setting and the props change the
	// drawing too. The pill moves without a change of size, which the observer does not see.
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
	/* The whole window, under the page. The shadow of open Ambient is outside its shape. */
	.glass {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
