<script lang="ts">
	import BringToFront from '@lucide/svelte/icons/bring-to-front';
	import ScanEye from '@lucide/svelte/icons/scan-eye';
	import type { Monitor } from '@tauri-apps/api/window';
	import BackgroundSettings from '#lib/components/settings/BackgroundSettings.svelte';
	import ChoiceSelect from '#lib/components/settings/controls/ChoiceSelect.svelte';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { display } from '#lib/state/settings.svelte.ts';
	import { bringEdgeToFront, listMonitors } from '#lib/tauri/edge-window.ts';
	import { identifyScreens, prepareIdentify } from '#lib/tauri/identify.ts';

	const AUTO = 'auto';

	let monitors = $state.raw<Monitor[]>([]);
	listMonitors().then((found) => (monitors = found), console.error);

	// Prepare the boxes befor the click, so they show at once.
	$effect(() => prepareIdentify());

	const choices = $derived([
		{ value: AUTO, label: '自动（第一块副屏）' },
		...monitors
			.filter((m) => m.name)
			.map((m) => ({ value: m.name!, label: `${m.name} · ${m.size.width} × ${m.size.height}` }))
	]);
</script>

<!-- How the Edge turns its pages is in Edge > Pages, beside the previews that turn the same way. The
     theme, which Ambient and this window share, is in App > Appearance. -->
<PageHeader
	title="副屏显示"
	description="副屏窗口专为 Corsair Xeneon Edge 设计，但也适用于任何显示器。"
>
	{#snippet actions()}
		<Button variant="outline" onclick={() => bringEdgeToFront().catch(console.error)}>
			<BringToFront />置顶显示</Button>
	{/snippet}
</PageHeader>

<div class="grid gap-8">
	<SettingsGroup title="屏幕">
		<SettingsRow label="Monitor" description="副屏要显示在哪块显示器上。">
			<ChoiceSelect
				class="w-80"
				{choices}
				value={display.current.monitor ?? AUTO}
				onchange={(value) => (display.current = { monitor: value === AUTO ? null : value })}
			/>
			<Button variant="outline" onclick={() => identifyScreens().catch(console.error)}>
				<ScanEye />识别屏幕</Button>
		</SettingsRow>
	</SettingsGroup>

	<BackgroundSettings />
</div>
