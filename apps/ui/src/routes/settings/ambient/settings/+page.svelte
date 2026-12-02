<script lang="ts">
	import Droplets from '@lucide/svelte/icons/droplets';
	import Moon from '@lucide/svelte/icons/moon';
	import RectangleHorizontal from '@lucide/svelte/icons/rectangle-horizontal';
	import Sun from '@lucide/svelte/icons/sun';
	import SunMoon from '@lucide/svelte/icons/sun-moon';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { slide } from 'svelte/transition';
	import SegmentedControl from '#lib/components/settings/controls/SegmentedControl.svelte';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import PageTurningSettings from '#lib/components/settings/PageTurningSettings.svelte';
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import {
		ambientAppearance,
		ambientAutoTurn,
		ambientAutoTurnSeconds,
		ambientGlassTone,
		ambientOn,
		ambientPageDirection,
		ambientPageTransition,
		ambientShape
	} from '#lib/state/settings.svelte.ts';
	import { switchAmbient } from '#lib/tauri/ambient.ts';

	const id = $props.id();

	const SHAPES = [
		{ shape: 'notch', label: 'Notch' },
		{ shape: 'pill', label: 'Pill' }
	] as const;

	const APPEARANCES = [
		{ appearance: 'plain', label: 'Plain', icon: RectangleHorizontal },
		{ appearance: 'glass', label: 'Liquid glass', icon: Droplets }
	] as const;

	const TONES = [
		{ tone: 'auto', label: 'Automatic', icon: SunMoon },
		{ tone: 'dark', label: 'Dark', icon: Moon },
		{ tone: 'light', label: 'Light', icon: Sun }
	] as const;

	/** How long closed Ambient shows a page before it turns to the next, in seconds. */
	const INTERVALS = [
		{ seconds: 5, label: '5 s' },
		{ seconds: 10, label: '10 s' },
		{ seconds: 30, label: '30 s' },
		{ seconds: 60, label: '1 min' },
		{ seconds: 300, label: '5 min' }
	] as const;

	/**
	 * A row that comes with a setting opens like a drawer and fades in, and goes the same way. The
	 * line above it grows and shrinks with it.
	 */
	function reveal(node: Element) {
		const drawer = slide(node, {
			duration: prefersReducedMotion.current ? 0 : 250,
			easing: cubicOut
		});
		return { ...drawer, css: (t: number, u: number) => `${drawer.css?.(t, u) ?? ''};opacity:${t}` };
	}
</script>

<!-- The two shapes under the top edge of the screen, drawn like the Lucide icons beside them. -->
{#snippet shapeIcon(shape: 'notch' | 'pill')}
	<svg
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path d="M2 4h20" />
		{#if shape === 'notch'}
			<path d="M6 4a2 2 0 0 1 2 2v3a3 3 0 0 0 3 3h2a3 3 0 0 0 3-3V6a2 2 0 0 1 2-2" />
		{:else}
			<rect x="6" y="8" width="12" height="6" rx="3" />
		{/if}
	</svg>
{/snippet}

{#snippet glassNote()}
	Liquid glass is a tryout. It reads the screen behind Ambient, so while it is on, Ambient does not
	show in screenshots, recordings or screen sharing.
{/snippet}

<PageHeader
	title="Ambient"
	description="A notch or a pill at the top of the main screen. Closed, it shows one widget. Rest the pointer on it to open it and see a page of widgets."
/>

<div class="grid gap-8">
	<SettingsGroup title="Main screen">
		<SettingsRow
			label="Show Ambient"
			description="Shows Ambient at the top of the main screen. It hides while another app is full screen."
			for="{id}-ambient"
		>
			<Switch
				id="{id}-ambient"
				bind:checked={() => ambientOn.current, (on) => void switchAmbient(on).catch(console.error)}
			/>
		</SettingsRow>
	</SettingsGroup>
	<PageTurningSettings
		screen="Ambient"
		direction={ambientPageDirection}
		transition={ambientPageTransition}
		note="Closed, Ambient turns its widget the same way. The Edge has its own settings for this."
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
	<SettingsGroup title="Appearance" note={glassNote}>
		<SettingsRow
			label="Shape"
			description="A notch hangs from the top edge of the screen. A pill floats a little below it."
		>
			<SegmentedControl
				name="Ambient shape"
				items={SHAPES}
				selected={(s) => s.shape === ambientShape.current}
				onpick={(s) => (ambientShape.current = s.shape)}
			>
				{#snippet label(s)}{@render shapeIcon(s.shape)}{s.label}{/snippet}
			</SegmentedControl>
		</SettingsRow>
		<SettingsRow
			label="Material"
			description="Plain is solid black. Liquid glass blurs and bends what is behind Ambient."
		>
			<SegmentedControl
				name="Ambient material"
				items={APPEARANCES}
				selected={(a) => a.appearance === ambientAppearance.current}
				onpick={(a) => (ambientAppearance.current = a.appearance)}
			>
				{#snippet label(a)}<a.icon />{a.label}{/snippet}
			</SegmentedControl>
		</SettingsRow>
		{#if ambientAppearance.current === 'glass'}
			<div transition:reveal>
				<SettingsRow
					label="Glass tone"
					description="Automatic is dark glass with light text over a dark background, and light glass with dark text over a bright one."
				>
					<SegmentedControl
						name="Liquid glass tone"
						items={TONES}
						selected={(t) => t.tone === ambientGlassTone.current}
						onpick={(t) => (ambientGlassTone.current = t.tone)}
					>
						{#snippet label(t)}<t.icon />{t.label}{/snippet}
					</SegmentedControl>
				</SettingsRow>
			</div>
		{/if}
	</SettingsGroup>
</div>
