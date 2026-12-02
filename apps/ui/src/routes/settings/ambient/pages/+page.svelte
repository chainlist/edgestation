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
		{ seconds: 10, label: '10 s' },
		{ seconds: 30, label: '30 s' },
		{ seconds: 60, label: '1 min' },
		{ seconds: 300, label: '5 min' }
	] as const;
</script>

<PageList
	title="Ambient pages"
	description="Rest the pointer on Ambient to open it. Each page has its own grid, and its own widget for closed Ambient."
/>

<!-- How Ambient turns its pages, open and closed. The preview above turns the same way. -->
<div class="mt-8">
	<PageTurningSettings
		screen="Ambient"
		direction={ambientPageDirection}
		transition={ambientPageTransition}
		note="Closed, Ambient turns its widget the same way. The Edge has its own settings for this, in Edge > Pages."
	>
		<SettingsRow
			label="Turn automatically"
			description="Closed, Ambient goes to the next page on its own. After the last page, it starts again at the first."
			for="{id}-auto-turn"
		>
			<Switch id="{id}-auto-turn" bind:checked={ambientAutoTurn.current} />
		</SettingsRow>
		{#if ambientAutoTurn.current}
			<div transition:reveal>
				<SettingsRow label="Show each page for" description="The time before the next page.">
					<SegmentedControl
						name="Time on each page"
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
