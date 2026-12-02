<script lang="ts">
	import Settings from '@lucide/svelte/icons/settings';
	import X from '@lucide/svelte/icons/x';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import SettingsSection from '#lib/components/settings/SettingsSection.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import { setClosedWidget } from '#lib/layout/pages.ts';
	import type { Page } from '#lib/layout/types.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';
	import { hasSettings } from '#lib/widgets/settings.ts';
	import { showsOn } from '#lib/widgets/surfaces.ts';
	import ClosedPreview from './ClosedPreview.svelte';
	import WidgetPicker from './WidgetPicker.svelte';

	let {
		page,
		selected,
		onsettings
	}: {
		page: Page;
		/** The widget whose settings are open, on the grid or closed. */
		selected?: string;
		/** Opens the settings of the closed widget, or closes them if they are open. */
		onsettings: (id: string) => void;
	} = $props();

	const { editPage } = getPageSet();

	let open = $state(false);

	const closed = $derived(page.closed);
	const widget = $derived(closed && installed.current.find((w) => w.id === closed.widget));
	const configurable = $derived(closed && hasSettings(widget, closed.settings));
	// A widget without `ambient: true` in its manifest, picked before the rule. Ambient does not
	// mount it.
	const unfit = $derived(widget && !showsOn(widget, 'ambient'));

	function pick(widget: string | undefined) {
		editPage(page.id, (p) => setClosedWidget(p, widget));
		open = false;
	}
</script>

<!-- The one widget of closed Ambient, in a copy of closed Ambient at the scale of the grid below.
     As on the grid, a click on the widget opens its settings, in the settings sheet of the editor. -->
<SettingsSection title="Closed">
	<ClosedPreview
		{page}
		selected={!!closed && closed.id === selected}
		onselect={closed && configurable && !unfit ? () => onsettings(closed.id) : undefined}
	/>
	<Card.Root class="gap-0 py-0">
		<SettingsRow
			label={closed ? widgetName(closed.widget) : 'No widget'}
			description={unfit
				? `${widget?.name} has no layout for closed Ambient, so Ambient stays empty. Pick another widget.`
				: 'Closed, Ambient is a small bar on the top edge that shows one widget.'}
		>
			{#if closed && configurable && !unfit}
				<Button variant="outline" onclick={() => onsettings(closed.id)}><Settings />Settings</Button
				>
			{/if}
			<WidgetPicker
				bind:open
				variant="outline"
				title="Closed widget"
				description="Pick the widget that Ambient shows while it is closed. Only widgets made for it are listed."
				verb="Show"
				surface="ambient"
				onpick={(widget) => pick(widget.id)}
			>
				{closed ? 'Change' : 'Pick a widget'}
			</WidgetPicker>
			{#if closed}
				<Button
					size="icon"
					variant="ghost"
					aria-label="Remove"
					title="Remove"
					onclick={() => pick(undefined)}
				>
					<X />
				</Button>
			{/if}
		</SettingsRow>
	</Card.Root>
</SettingsSection>
