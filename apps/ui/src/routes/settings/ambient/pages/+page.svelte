<script lang="ts">
	import SegmentedControl from '#lib/components/settings/controls/SegmentedControl.svelte';
	import PageTurningSettings from '#lib/components/settings/PageTurningSettings.svelte';
	import PageList from '#lib/components/settings/pages/PageList.svelte';
	import { reveal } from '#lib/components/settings/reveal.ts';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import {
		ambientAutoTurn,
		ambientAutoTurnSeconds,
		ambientPageDirection,
		ambientPageTransition
	} from '#lib/state/settings.svelte.ts';

	const id = $props.id();

	/** How long closed Ambient shows a page before it turns to the next, in seconds. */
	const INTERVALS = [
		{ seconds: 5, label: '5 s' },
		{ seconds: 10, label: '10 秒' },
		{ seconds: 30, label: '30 秒' },
		{ seconds: 60, label: '1 分钟' },
		{ seconds: 300, label: '5 分钟' }
	] as const;
</script>

<PageList
	title="氛围模式页面"
	description="将鼠标停在氛围模式上即可展开。每个页面都有自己的网格，以及收起时显示的小部件。"
/>

<!-- How Ambient turns its pages, open and closed. The preview above turns the same way. -->
<div class="mt-8">
	<PageTurningSettings
		screen="氛围模式"
		direction={ambientPageDirection}
		transition={ambientPageTransition}
		note="Closed, Ambient turns its widget the same way. The Edge has its own settings for this, in Edge > Pages."
	>
		<SettingsRow
			label="自动翻页"
			description="收起后，氛围模式会自动翻到下一页；翻完最后一页后会回到第一页重新开始。"
			for="{id}-auto-turn"
		>
			<Switch id="{id}-auto-turn" bind:checked={ambientAutoTurn.current} />
		</SettingsRow>
		{#if ambientAutoTurn.current}
			<div transition:reveal>
				<SettingsRow label="每页停留时间" description="翻到下一页前的停留时间。">
					<SegmentedControl
						name="每页停留时间"
						items={INTERVALS}
						selected={(i) => i.seconds === ambientAutoTurnSeconds.current}
						onpick={(i) => (ambientAutoTurnSeconds.current = i.seconds)}
					>
						{#snippet label(i)}{i.label}{/snippet}
					</SegmentedControl>
				</SettingsRow>
			</div>
		{/if}
	</PageTurningSettings>
</div>
