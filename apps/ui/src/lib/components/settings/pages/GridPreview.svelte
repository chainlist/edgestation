<script lang="ts">
	import type { Snippet } from 'svelte';
	import { AMBIENT } from '#lib/layout/ambient.ts';
	import { cellStyle, gridStyle } from '#lib/layout/grid.ts';
	import type { Page } from '#lib/layout/types.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import AmbientScreen from './AmbientScreen.svelte';

	let {
		page,
		label,
		children,
		ref = $bindable()
	}: {
		page: Pick<Page, 'id' | 'cols' | 'rows'>;
		/** A caption on the copy of open Ambient (see AmbientScreen). An Edge page has none. */
		label?: string;
		children: Snippet;
		ref?: HTMLElement;
	} = $props();

	const { screen, closed: ambient } = getPageSet();
	const cells = $derived(page.cols * page.rows);
	/**
	 * The view transition name comes from the page, so the settings transitions change a page card
	 * into its editor and back.
	 */
	const name = $derived(`page-${page.id}`);
	/** The space around and between the widgets of open Ambient, at the scale of the copy. */
	const SPACE = `calc(${AMBIENT.gap} * var(--px))`;
</script>

{#snippet grid()}
	{#each { length: cells }, i (i)}
		<div
			class="rounded-sm bg-muted/50"
			style={cellStyle({ x: i % page.cols, y: Math.floor(i / page.cols), w: 1, h: 1 })}
		></div>
	{/each}
	{@render children()}
{/snippet}

{#if ambient}
	<!-- An Ambient page in a copy of open Ambient, with the spacing of the real page. -->
	<AmbientScreen
		open
		{label}
		data-page={page.id}
		style="view-transition-name:{name};view-transition-class:page-grid"
	>
		<div
			bind:this={ref}
			class="grid size-full"
			style={gridStyle(page)}
			style:gap={SPACE}
			style:padding={SPACE}
		>
			{@render grid()}
		</div>
	</AmbientScreen>
{:else}
	<!-- A small page with the same grid styles as the real page, in the shape of its screen. A tall
	     screen stays below 60% of the window heigth. -->
	<div
		bind:this={ref}
		data-page={page.id}
		data-preview
		class="mx-auto grid gap-1 rounded-lg border bg-background p-1"
		style="{gridStyle(page)};aspect-ratio:{screen.aspect};width:min(100%, 60vh * {screen.aspect})"
		style:view-transition-name={name}
		style:view-transition-class="page-grid"
	>
		{@render grid()}
	</div>
{/if}
