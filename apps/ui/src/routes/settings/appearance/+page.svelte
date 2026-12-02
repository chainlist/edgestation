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
		{ mode: 'dark', label: 'Dark', icon: Moon },
		{ mode: 'light', label: 'Light', icon: Sun }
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
	title="Appearance"
	description="Colors and corners of the Edge, Ambient and this window."
/>

<div class="grid gap-8">
	<SettingsGroup title="Theme">
		<SettingsRow
			label="Mode"
			description="Light or dark surfaces and text, on the Edge and in this window. Ambient stays dark, or takes the tone of its liquid glass."
		>
			<SegmentedControl
				name="Mode"
				items={MODES}
				selected={(m) => m.mode === theme.current.mode}
				onpick={(m) => set({ mode: m.mode })}
			>
				{#snippet label(m)}<m.icon />{m.label}{/snippet}
			</SegmentedControl>
		</SettingsRow>
		<SettingsRow
			label="Corner radius"
			description="Of widgets, cards and buttons."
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

	<SettingsGroup title="Accent color">
		<SettingsRow label="Preset" description="A starting point; fine-tune it below.">
			<div role="group" aria-label="Accent presets" class="flex flex-wrap gap-2.5">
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
		<SettingsRow label="Hue" description="Position on the color wheel." for="{id}-hue">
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
		<SettingsRow label="Saturation" description="From gray at 0 to vivid." for="{id}-saturation">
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
			Widgets can use the same colors through CSS variables, such as
			{@render cssVar('--primary')}, {@render cssVar('--card')} and
			{@render cssVar('--muted-foreground')}.
		{/snippet}
	</SettingsGroup>
</div>
