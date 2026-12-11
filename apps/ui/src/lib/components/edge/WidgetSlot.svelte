<script lang="ts">
	import { getGlassCards } from '#lib/glass/cards.ts';
	import { cellStyle } from '#lib/layout/grid.ts';
	import type { Placement } from '#lib/layout/types.ts';
	import type { Pause } from '#lib/widgets/api/timers.ts';
	import WidgetHost from './WidgetHost.svelte';

	let { item, pause, started }: { item: Placement; pause: Pause; started: boolean } = $props();

	const glass = getGlassCards();
</script>

<!-- contain-strict keeps the layout and paint work of a widget inside its cell. -->
<div
	{@attach (card) => {
		if (glass?.on) return glass.add(card);
	}}
	class={[
		'overflow-hidden rounded-xl text-card-foreground contain-strict',
		!glass?.on &&
			'border bg-card/[var(--widget-opacity,100%)] [backdrop-filter:var(--widget-backdrop,none)]'
	]}
	style={cellStyle(item)}
>
	{#if started}
		<WidgetHost {item} {pause} />
	{/if}
</div>
