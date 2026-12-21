<script lang="ts">
	import NumberField from '#lib/components/settings/controls/NumberField.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { type Persisted, patch } from '#lib/state/persisted.svelte.ts';
	import type { GlassInterval } from '#lib/state/settings.svelte.ts';

	let { setting, when }: { setting: Persisted<GlassInterval>; when: string } = $props();
</script>

<SettingsRow
	label="玻璃刷新间隔"
	description="时间越短，玻璃后面的背景越流畅，但会占用更多 CPU。{when}"
>
	<span class="text-muted-foreground">活动时</span>
	<NumberField
		label="活动时刷新间隔"
		value={setting.current.active}
		min={16}
		max={1000}
		onchange={(active) => patch(setting, { active })}
	/>
	<span class="text-muted-foreground">空闲时</span>
	<NumberField
		label="空闲时刷新间隔"
		value={setting.current.idle}
		min={16}
		max={1000}
		onchange={(idle) => patch(setting, { idle })}
	/>
	<span class="text-muted-foreground">ms</span>
</SettingsRow>
