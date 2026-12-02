<script lang="ts">
	import { cellStyle } from '#lib/layout/grid.ts';
	import type { Placement } from '#lib/layout/types.ts';
	import type { Pause } from '#lib/widgets/api/timers.ts';
	import WidgetHost from './WidgetHost.svelte';

	let { item, pause, started }: { item: Placement; pause: Pause; started: boolean } = $props();
</script>

<!-- contain-strict keeps the layout and paint work of a widget inside its cell. The settings of the
     Edge page set the card opacity and blur (see widgetGlassVars). Without them, the card is
     opaque. -->
<div
	class="overflow-hidden rounded-xl border bg-card/[var(--widget-opacity,100%)] text-card-foreground [backdrop-filter:var(--widget-backdrop,none)] contain-strict"
	style={cellStyle(item)}
>
	<!-- The card shows at once, but the widget mounts only once its page has shown (`started`). -->
	{#if started}
		<WidgetHost {item} {pause} />
	{/if}
</div>
