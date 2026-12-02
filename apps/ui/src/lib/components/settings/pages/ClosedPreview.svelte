<script lang="ts">
	import type { Page } from '#lib/layout/types.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';
	import { showsOn } from '#lib/widgets/surfaces.ts';
	import AmbientScreen from './AmbientScreen.svelte';
	import PreviewItem from './PreviewItem.svelte';

	let {
		page,
		label,
		selected = false,
		onselect
	}: {
		page: Page;
		/** A caption on the copy of closed Ambient (see AmbientScreen). */
		label?: string;
		/** Draws a ring around the widget, while its settings are open. */
		selected?: boolean;
		/** Makes the widget a button, for example to open its settings. */
		onselect?: () => void;
	} = $props();

	/** The closed widget fills closed Ambient, which has one cell. */
	const CELL = { x: 0, y: 0, w: 1, h: 1 };

	const closed = $derived(page.closed);
	const widget = $derived(closed && installed.current.find((w) => w.id === closed.widget));
	// Ambient does not mount a widget that has no layout for closed Ambient (see ClosedWidget).
	const unfit = $derived(!!widget && !showsOn(widget, 'ambient'));
</script>

<!-- Closed Ambient with the closed widget of the page, at the scale of the copy of the open page
     (see GridPreview). Its view transition name comes from the page, so it moves between the page
     list and the editor too. -->
<AmbientScreen
	open={false}
	{label}
	data-page-closed={page.id}
	style="view-transition-name:closed-{page.id};view-transition-class:page-grid"
>
	<div class="grid size-full p-[calc(4*var(--px))]">
		{#if closed}
			{#if onselect}
				<button
					type="button"
					class="grid rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
					aria-label="{widgetName(closed.widget)} settings"
					onclick={onselect}
				>
					<PreviewItem
						widget={closed.widget}
						rect={CELL}
						invalid={unfit}
						class={[selected && 'ring-2 ring-primary']}
					/>
				</button>
			{:else}
				<PreviewItem widget={closed.widget} rect={CELL} invalid={unfit} />
			{/if}
		{/if}
	</div>
</AmbientScreen>
