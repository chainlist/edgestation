<script lang="ts">
	import NumberField from '#lib/components/settings/controls/NumberField.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { type Persisted, patch } from '#lib/state/persisted.svelte.ts';
	import type { GlassInterval } from '#lib/state/settings.svelte.ts';

	let { setting, when }: { setting: Persisted<GlassInterval>; when: string } = $props();
</script>

<SettingsRow
	label="Glass refresh"
	description="A shorter time makes the background behind the glass more fluid, but uses more CPU. {when}"
>
	<span class="text-muted-foreground">Active</span>
	<NumberField
		label="Active refresh time"
		value={setting.current.active}
		min={16}
		max={1000}
		onchange={(active) => patch(setting, { active })}
	/>
	<span class="text-muted-foreground">Idle</span>
	<NumberField
		label="Idle refresh time"
		value={setting.current.idle}
		min={16}
		max={1000}
		onchange={(idle) => patch(setting, { idle })}
	/>
	<span class="text-muted-foreground">ms</span>
</SettingsRow>
