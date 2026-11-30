<script lang="ts">
	import EdgeBackground from '#lib/components/edge/EdgeBackground.svelte';
	import { cellStyle, gridStyle } from '#lib/layout/grid.ts';
	import type { Page } from '#lib/layout/types.ts';
	import { edgeScreen } from '#lib/state/edge-screen.svelte.ts';
	import { type BackgroundFrame, dragFrame, widgetGlassStyle } from '#lib/theme/background.ts';

	let {
		src,
		video,
		frame,
		blur,
		opacity,
		widgetBlur,
		radius,
		page,
		onmove,
		onerror
	}: {
		/** The background image or video, as EdgeBackground takes it. */
		src: string;
		video: boolean;
		/** A drag or an arrow key moves the background, and `onmove` gets the new position. */
		frame: BackgroundFrame;
		/** The blur of the background, from 0 to 1. */
		blur: number;
		/** The opacity of the widget cards and the blur behind them, from 0 to 1. */
		opacity: number;
		widgetBlur: number;
		/** The corner radius of the theme, in rem. */
		radius: number;
		/** The page who's widgets show as empty cards. */
		page?: Page;
		onmove: (position: Pick<BackgroundFrame, 'x' | 'y'>) => void;
		onerror?: () => void;
	} = $props();

	/**
	 * Converts a length in CSS pixels on the Edge to `cqmin` of this preview. The length is the
	 * same part of the shorter side as on the Edge window, for all displays and scales.
	 */
	const edge = (px: number) => `${(px / edgeScreen.shortSide) * 100}cqmin`;

	const glass = $derived(widgetGlassStyle(opacity, widgetBlur));

	let box: HTMLButtonElement;
	let natural = $state<{ width: number; height: number }>();
	let pointer: { x: number; y: number } | undefined;

	function move(dx: number, dy: number) {
		if (!natural) return;
		onmove(dragFrame(frame, dx, dy, { width: box.clientWidth, height: box.clientHeight }, natural));
	}

	/** An arrow key moves the background as a drag of a twentieth of the preview width. */
	function nudge(event: KeyboardEvent) {
		const step = box.clientWidth / 20;
		const keys: Record<string, [number, number]> = {
			ArrowLeft: [-step, 0],
			ArrowRight: [step, 0],
			ArrowUp: [0, -step],
			ArrowDown: [0, step]
		};
		const delta = keys[event.key];
		if (!delta) return;
		event.preventDefault();
		move(...delta);
	}
</script>

<!-- A small copy of the Edge, drawn like the real one (see the Edge page, GridPage and WidgetSlot).
     It has the shape of the Edge and fits in 14rem × 6rem, wide or tall. It is a size container,
     so blurs and spacing scale with it. -->
<button
	bind:this={box}
	type="button"
	aria-label="Move the background. Drag it or use the arrow keys."
	class="[container-type:size] relative cursor-grab touch-none overflow-hidden rounded-md border bg-background shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
	style="aspect-ratio:{edgeScreen.aspect};width:min(14rem, 6rem * {edgeScreen.aspect});{glass}"
	onpointerdown={(e) => {
		e.currentTarget.setPointerCapture(e.pointerId);
		pointer = { x: e.clientX, y: e.clientY };
	}}
	onpointermove={(e) => {
		if (!pointer) return;
		move(e.clientX - pointer.x, e.clientY - pointer.y);
		pointer = { x: e.clientX, y: e.clientY };
	}}
	onpointerup={() => (pointer = undefined)}
	onpointercancel={() => (pointer = undefined)}
	onkeydown={nudge}
>
	<EdgeBackground {src} {video} {frame} {blur} bind:natural {onerror} />
	{#if page}
		<div
			class="relative grid size-full"
			style="{gridStyle(page)};gap:{edge(12)};padding:{edge(12)}"
		>
			{#each page.items as item (item.id)}
				<div
					class="border bg-card/[var(--widget-opacity,100%)] [backdrop-filter:var(--widget-backdrop,none)]"
					style="{cellStyle(item)};border-radius:{edge(radius * 16 * 1.4)}"
				></div>
			{/each}
		</div>
	{/if}
</button>
