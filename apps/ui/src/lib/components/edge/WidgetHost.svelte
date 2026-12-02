<script lang="ts">
	import type { Placement } from '#lib/layout/types.ts';
	import type { Pause } from '#lib/widgets/api/timers.ts';
	import { widgetRevision } from '#lib/widgets/revisions.svelte.ts';
	import type { WidgetSurface } from '#lib/widgets/types.ts';
	import WidgetError from './WidgetError.svelte';
	import WidgetMount from './WidgetMount.svelte';

	let {
		item,
		pause,
		surface = 'card'
	}: { item: Placement; pause: Pause; surface?: WidgetSurface } = $props();
</script>

<!-- When the marketplace replaces or removes the widget files, the widget mounts again from them.
     This is also true from its error card. -->
{#key widgetRevision(item.widget)}
	<svelte:boundary>
		<WidgetMount
			widget={item.widget}
			instance={item.id}
			settings={item.settings}
			profile={item.profile}
			{pause}
			{surface}
		/>
		{#snippet failed(error, reset)}
			<WidgetError name={item.widget} {error} {reset} />
		{/snippet}
	</svelte:boundary>
{/key}
