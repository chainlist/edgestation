<script lang="ts">
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { marketplaceOn } from '#lib/state/settings.svelte.ts';
	import { switchMarketplace } from '#lib/widgets/marketplace/state.svelte.ts';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';

	const id = $props.id();
	let asking = $state(false);
	let error = $state<string>();

	async function turn(on: boolean) {
		error = undefined;
		try {
			await switchMarketplace(on);
		} catch (reason) {
			error = `无法${on ? '开启' : '关闭'}小部件市场。${reason}`;
		}
	}
</script>

<!-- The switch shows the saved value only. Turning it on first asks for the warning to be
     accepted, and the host saves the change. -->
<Card.Root class="gap-0 py-0">
	<SettingsRow
		label="社区小部件"
		description="关闭此项时，你从市场安装的小部件不会运行。"
		{error}
		for={id}
	>
		<Switch
			{id}
			bind:checked={() => marketplaceOn.current, (on) => (on ? (asking = true) : void turn(false))}
		/>
	</SettingsRow>
</Card.Root>

<AlertDialog.Root bind:open={asking}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>开启小部件市场？</AlertDialog.Title>
			<AlertDialog.Description>小部件市场列出了其他人制作并分享的小部件。</AlertDialog.Description>
		</AlertDialog.Header>
		<p class="text-sm">每个小部件只在首次上架时审核，后续更新不会逐一审核。它与内置小部件拥有相同的权限，请只选择你信任的作者。</p>
		<p class="text-xs text-muted-foreground">你可以随时关闭小部件市场。</p>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>取消</AlertDialog.Cancel>
			<AlertDialog.Action
				onclick={() => {
					asking = false;
					void turn(true);
				}}
			>开启</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
