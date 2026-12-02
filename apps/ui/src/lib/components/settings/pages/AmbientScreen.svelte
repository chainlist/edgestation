<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { AMBIENT } from '#lib/layout/ambient.ts';
	import { type AmbientShape, ambientShape, theme } from '#lib/state/settings.svelte.ts';
	import { themeStyle } from '#lib/theme/vars.ts';

	let {
		open,
		shape: shapeOverride,
		label,
		children,
		class: className,
		style,
		...rest
	}: HTMLAttributes<HTMLDivElement> & {
		/** The shape of Ambient: open, which an Ambient page fills, or closed. */
		open: boolean;
		/** The shape to draw. Without it, the copy has the shape that the user picked. */
		shape?: AmbientShape;
		/** A caption in the bottom left corner, such as "Open". It hides if the copy is small. */
		label?: string;
		children: Snippet;
	} = $props();

	/** The part of the screen that shows around open Ambient, on the left, the right and below. */
	const MARGIN = 24;
	/** The width of the screen part, in CSS pixels of the real screen. */
	const WIDTH = AMBIENT.open.width + 2 * (AMBIENT.ear + MARGIN);
	const OPEN_HEIGHT = AMBIENT.open.height + MARGIN;

	const shape = $derived(open ? AMBIENT.open : AMBIENT.closed);
	const pill = $derived((shapeOverride ?? ambientShape.current) === 'pill');
	const radius = $derived(pill && !open ? AMBIENT.pill.closedRadius : shape.radius);
	// The copy is black, so what it shows gets the dark colors.
	const dark = $derived(themeStyle({ ...theme.current, mode: 'dark' }));
</script>

<!-- A small copy of the top of the main screen, with Ambient on its top edge or a little below it,
     drawn like the real one (see the Ambient page) but always black. Open and closed copies have
     the same width, so they have the same scale. Like GridPreview, the copy of open Ambient stays
     below 60% of the window height. The content uses `--px`, one CSS pixel of the real screen. -->
<div
	{...rest}
	data-preview
	class={[
		'[container-type:inline-size] relative mx-auto flex justify-center rounded-lg border bg-muted/50',
		className
	]}
	style="width:min(100%, 60vh * {WIDTH / OPEN_HEIGHT});--px:calc(100cqw / {WIDTH});{style ?? ''}"
>
	<div
		class={['ambient dark', pill && 'pill']}
		style="{dark};--w:{shape.width};--h:{shape.height};--r:{radius};--ear:{AMBIENT.ear};--gap:{AMBIENT
			.pill.gap};--margin:{MARGIN}"
	>
		<div class="body">{@render children()}</div>
	</div>
	{#if label}
		<span
			class="pointer-events-none absolute bottom-1.5 left-3 text-xs text-muted-foreground @max-2xl:hidden"
		>
			{label}
		</span>
	{/if}
</div>

<style>
	.ambient {
		position: relative;
		width: calc(var(--w) * var(--px));
		height: calc(var(--h) * var(--px));
		margin-bottom: calc(var(--margin) * var(--px));
		color: var(--card-foreground);
		--ear-size: calc(var(--ear) * var(--px));
	}

	/* The inward curves on the left and the right of the top edge, as on the Ambient page. */
	.ambient::before,
	.ambient::after {
		position: absolute;
		top: 0;
		width: var(--ear-size);
		height: var(--ear-size);
		content: '';
	}

	.ambient::before {
		right: 100%;
		background: radial-gradient(
			circle at 0 100%,
			transparent calc(var(--ear-size) - 0.75px),
			black var(--ear-size)
		);
	}

	.ambient::after {
		left: 100%;
		background: radial-gradient(
			circle at 100% 100%,
			transparent calc(var(--ear-size) - 0.75px),
			black var(--ear-size)
		);
	}

	.body {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: 0 0 calc(var(--r) * var(--px)) calc(var(--r) * var(--px));
		background: black;
	}

	/* The pill floats a little below the top edge, with no curves and four round corners. */
	.pill {
		margin-top: calc(var(--gap) * var(--px));
	}

	.pill::before,
	.pill::after {
		display: none;
	}

	.pill .body {
		border-radius: calc(var(--r) * var(--px));
	}
</style>
