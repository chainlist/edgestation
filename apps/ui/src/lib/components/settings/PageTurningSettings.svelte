<script lang="ts">
	import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import Blend from '@lucide/svelte/icons/blend';
	import GalleryHorizontal from '@lucide/svelte/icons/gallery-horizontal';
	import GalleryVertical from '@lucide/svelte/icons/gallery-vertical';
	import type { Snippet } from 'svelte';
	import type { Persisted } from '#lib/state/persisted.svelte.ts';
	import type { PageDirection, PageTransition } from '#lib/state/settings.svelte.ts';
	import SegmentedControl from './controls/SegmentedControl.svelte';
	import SettingsGroup from './SettingsGroup.svelte';
	import SettingsRow from './SettingsRow.svelte';

	let {
		screen,
		direction,
		transition,
		note,
		children
	}: {
		/** The screen in a sentence, such as "the Edge". */
		screen: string;
		/** The page settings of that screen. Each screen has its own. */
		direction: Persisted<PageDirection>;
		transition: Persisted<PageTransition>;
		/** Shows below the settings. */
		note?: string;
		/** More rows that only this screen has. They come after the common ones. */
		children?: Snippet;
	} = $props();

	const DIRECTIONS = [
		{ direction: 'horizontal', label: '水平', icon: ArrowLeftRight },
		{ direction: 'vertical', label: '垂直', icon: ArrowUpDown }
	] as const;

	// The Slide icon follows the swipe direction of the pages.
	const TRANSITIONS = $derived([
		{
			transition: 'slide',
			label: '滑动',
			icon: direction.current === 'vertical' ? GalleryVertical : GalleryHorizontal
		},
		{ transition: 'fade', label: '淡入淡出', icon: Blend }
	] as const);
</script>

{#snippet noteText()}{note}{/snippet}

<!-- How a screen turns its pages. Its page previews in Settings turn the same way. -->
<SettingsGroup title="翻页" note={note ? noteText : undefined}>
	<SettingsRow label="滑动方向" description="在{screen}上滑动翻页的方向（单指或双指均可）。">
		<SegmentedControl
			name="滑动方向"
			items={DIRECTIONS}
			selected={(d) => d.direction === direction.current}
			onpick={(d) => (direction.current = d.direction)}
		>
			{#snippet label(d)}<d.icon />{d.label}{/snippet}
		</SegmentedControl>
	</SettingsRow>
	<SettingsRow label="切换效果" description="页面之间切换的方式。">
		<SegmentedControl
			name="Page transition"
			items={TRANSITIONS}
			selected={(t) => t.transition === transition.current}
			onpick={(t) => (transition.current = t.transition)}
		>
			{#snippet label(t)}<t.icon />{t.label}{/snippet}
		</SegmentedControl>
	</SettingsRow>
	{@render children?.()}
</SettingsGroup>
