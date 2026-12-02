<script lang="ts">
	import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import Blend from '@lucide/svelte/icons/blend';
	import GalleryHorizontal from '@lucide/svelte/icons/gallery-horizontal';
	import GalleryVertical from '@lucide/svelte/icons/gallery-vertical';
	import PageList from '#lib/components/settings/pages/PageList.svelte';
	import SegmentedControl from '#lib/components/settings/controls/SegmentedControl.svelte';
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { pageDirection, pageTransition } from '#lib/state/settings.svelte.ts';

	const DIRECTIONS = [
		{ direction: 'horizontal', label: 'Horizontal', icon: ArrowLeftRight },
		{ direction: 'vertical', label: 'Vertical', icon: ArrowUpDown }
	] as const;

	// The Slide icon follows the swipe direction of the pages.
	const TRANSITIONS = $derived([
		{
			transition: 'slide',
			label: 'Slide',
			icon: pageDirection.current === 'vertical' ? GalleryVertical : GalleryHorizontal
		},
		{ transition: 'fade', label: 'Fade', icon: Blend }
	] as const);
</script>

<PageList
	title="Pages"
	description="Swipe with two fingers between pages on the Edge. Each page has its own grid."
/>

<!-- These two settings controll how the Edge turns pages. The preview above turns the same way. -->
<div class="mt-8">
	<SettingsGroup title="Turning pages">
		<SettingsRow label="Swipe direction" description="Which way you swipe on the Edge.">
			<SegmentedControl
				name="Swipe direction"
				items={DIRECTIONS}
				selected={(d) => d.direction === pageDirection.current}
				onpick={(d) => (pageDirection.current = d.direction)}
			>
				{#snippet label(d)}<d.icon />{d.label}{/snippet}
			</SegmentedControl>
		</SettingsRow>
		<SettingsRow label="Transition" description="How one page gives way to the next.">
			<SegmentedControl
				name="Page transition"
				items={TRANSITIONS}
				selected={(t) => t.transition === pageTransition.current}
				onpick={(t) => (pageTransition.current = t.transition)}
			>
				{#snippet label(t)}<t.icon />{t.label}{/snippet}
			</SegmentedControl>
		</SettingsRow>
	</SettingsGroup>
</div>
