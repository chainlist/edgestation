<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import SegmentedControl from '#lib/components/settings/controls/SegmentedControl.svelte';
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import SliderInput from '#lib/components/settings/controls/SliderInput.svelte';
	import { patch } from '#lib/state/persisted.svelte.ts';
	import { theme } from '#lib/state/settings.svelte.ts';
	import { ACCENTS } from '#lib/theme/presets.ts';
	import type { ThemeSettings } from '#lib/theme/types.ts';

	const MODES = [
		{ mode: 'dark', label: '深色', icon: Moon },
		{ mode: 'light', label: '浅色', icon: Sun }
	] as const;

	const id = $props.id();
	const set = (changes: Partial<ThemeSettings>) => patch(theme, changes);
</script>

{#snippet cssVar(name: string)}
	<code class="rounded bg-muted px-1 font-mono text-xs whitespace-nowrap text-foreground"
		>var({name})</code
	>
{/snippet}

<!-- The theme of every window: the Edge, Ambient and Settings. What only one screen has, such as the
     background of the Edge or the glass of Ambient, is in that screen's Display section. -->
<PageHeader
	title="外观"
	description="副屏、氛围模式以及本窗口的颜色与圆角。"
/>

<div class="grid gap-8">
	<SettingsGroup title="主题">
		<SettingsRow
			label="模式"
			description="副屏和本窗口使用浅色或深色的界面与文字。氛围模式会保持深色，或跟随其液态玻璃的色调。"
		>
			<SegmentedControl
				name="模式"
				items={MODES}
				selected={(m) => m.mode === theme.current.mode}
				onpick={(m) => set({ mode: m.mode })}
			>
				{#snippet label(m)}<m.icon />{m.label}{/snippet}
			</SegmentedControl>
		</SettingsRow>
		<SettingsRow
			label="圆角半径"
			description="小部件、卡片和按钮的圆角。"
			for="{id}-radius"
		>
			<SliderInput
				id="{id}-radius"
				value={theme.current.radius}
				min={0}
				max={1.5}
				step={0.125}
				format={(v) => `${v}rem`}
				onchange={(radius) => set({ radius })}
			/>
		</SettingsRow>
	</SettingsGroup>

	<SettingsGroup title="强调色">
		<SettingsRow label="预设" description="选一个起点，然后在下面微调。">
			<div role="group" aria-label="强调色预设" class="flex flex-wrap gap-2.5">
				{#each ACCENTS as accent (accent.name)}
					{@const on = accent.hue === theme.current.hue && accent.chroma === theme.current.chroma}
					<button
						type="button"
						title={accent.name}
						aria-label={accent.name}
						aria-pressed={on}
						class={[
							'grid size-7 place-items-center rounded-full ring-offset-2 ring-offset-card transition-shadow outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
							on ? 'ring-2 ring-foreground/70' : 'hover:ring-2 hover:ring-foreground/20'
						]}
						style:background="oklch(0.7 {accent.chroma}
						{accent.hue})"
						onclick={() => set({ hue: accent.hue, chroma: accent.chroma })}
					>
						{#if on}<Check class="size-4 text-black/70" />{/if}
					</button>
				{/each}
			</div>
		</SettingsRow>
		<SettingsRow label="色相" description="在色轮上的位置。" for="{id}-hue">
			<SliderInput
				id="{id}-hue"
				value={theme.current.hue}
				min={0}
				max={360}
				step={1}
				format={(v) => `${v}°`}
				onchange={(hue) => set({ hue })}
			/>
		</SettingsRow>
		<SettingsRow label="饱和度" description="0 为灰色，数值越大越鲜艳。" for="{id}-saturation">
			<SliderInput
				id="{id}-saturation"
				value={theme.current.chroma}
				min={0}
				max={0.3}
				step={0.01}
				format={(v) => v.toFixed(2)}
				onchange={(chroma) => set({ chroma })}
			/>
		</SettingsRow>
		{#snippet note()}
			小部件也可以通过 CSS 变量使用相同的颜色，例如
			{@render cssVar('--primary')}、{@render cssVar('--card')} 和
			{@render cssVar('--muted-foreground')}。
		{/snippet}
	</SettingsGroup>
</div>
