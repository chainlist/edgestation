<script lang="ts">
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { ambientOn } from '#lib/state/settings.svelte.ts';
	import { switchAmbient } from '#lib/tauri/ambient.ts';

	const id = $props.id();
</script>

<PageHeader
	title="Ambient"
	description="A black notch on the top edge of the main screen. Closed, it shows one widget. Rest the pointer on it to open it and see a page of widgets."
/>

<SettingsGroup title="Main screen">
	<SettingsRow
		label="Show Ambient"
		description="Shows Ambient on the top edge of the main screen. It hides while another app is full screen."
		for="{id}-ambient"
	>
		<Switch
			id="{id}-ambient"
			bind:checked={() => ambientOn.current, (on) => void switchAmbient(on).catch(console.error)}
		/>
	</SettingsRow>
</SettingsGroup>
