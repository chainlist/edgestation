<script lang="ts">
	import Droplets from '@lucide/svelte/icons/droplets';
	import Moon from '@lucide/svelte/icons/moon';
	import RectangleHorizontal from '@lucide/svelte/icons/rectangle-horizontal';
	import Sun from '@lucide/svelte/icons/sun';
	import SunMoon from '@lucide/svelte/icons/sun-moon';
	import SegmentedControl from '#lib/components/settings/controls/SegmentedControl.svelte';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import GlassIntervalRow from '#lib/components/settings/GlassIntervalRow.svelte';
	import { reveal } from '#lib/components/settings/reveal.ts';
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import {
		ambientAppearance,
		ambientGlassInterval,
		ambientGlassTone,
		ambientHideOnFullscreen,
		ambientOn,
		ambientShape
	} from '#lib/state/settings.svelte.ts';
	import { switchAmbient } from '#lib/tauri/ambient.ts';

	const id = $props.id();

	const SHAPES = [
		{ shape: 'notch', label: '刘海' },
		{ shape: 'pill', label: '胶囊' }
	] as const;

	const APPEARANCES = [
		{ appearance: 'plain', label: '纯黑', icon: RectangleHorizontal },
		{ appearance: 'glass', label: '液态玻璃', icon: Droplets }
	] as const;

	const TONES = [
		{ tone: 'auto', label: '自动', icon: SunMoon },
		{ tone: 'dark', label: '深色', icon: Moon },
		{ tone: 'light', label: '浅色', icon: Sun }
	] as const;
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

{#snippet glassNote()}液态玻璃是试验性功能。它会读取氛围模式后面的画面，因此开启时氛围模式不会出现在截图、录屏或屏幕共享中。强调色和圆角可在「应用 → 外观」中设置。{/snippet}

<!-- How Ambient turns its pages is in Ambient > Pages, beside the previews that turn the same way. -->
<PageHeader
	title="氛围模式显示"
	description="在主屏顶部显示一个刘海或胶囊。收起时显示一个小部件，将鼠标停在上面即可展开并查看整页小部件。"
/>

<div class="grid gap-8">
	<SettingsGroup title="主屏">
		<SettingsRow
			label="显示氛围模式"
			description="在主屏顶部显示氛围模式。"
			for="{id}-ambient"
		>
			<Switch
				id="{id}-ambient"
				bind:checked={() => ambientOn.current, (on) => void switchAmbient(on).catch(console.error)}
			/>
		</SettingsRow>
		<SettingsRow
			label="全屏应用时隐藏"
			description="当其他应用（如视频或游戏）全屏时，隐藏氛围模式并暂停其小部件。EdgeStation 自身不计入。"
			for="{id}-fullscreen"
		>
			<Switch
				id="{id}-fullscreen"
				bind:checked={
					() => ambientHideOnFullscreen.current, (on) => (ambientHideOnFullscreen.current = on)
				}
			/>
		</SettingsRow>
	</SettingsGroup>
	<SettingsGroup title="形状与材质" note={glassNote}>
		<SettingsRow
			label="形状"
			description="刘海从屏幕顶部边缘垂下，胶囊则悬浮在顶部稍下方。"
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
			label="材质"
			description="“纯黑”为纯黑色背景；“液态玻璃”会模糊并折射氛围模式后面的画面。"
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
					label="玻璃色调"
					description="“自动”会在深色背景上使用深色玻璃配浅色文字，在浅色背景上使用浅色玻璃配深色文字。"
				>
					<SegmentedControl
						name="液态玻璃色调"
						items={TONES}
						selected={(t) => t.tone === ambientGlassTone.current}
						onpick={(t) => (ambientGlassTone.current = t.tone)}
					>
						{#snippet label(t)}<t.icon />{t.label}{/snippet}
					</SegmentedControl>
				</SettingsRow>
				<GlassIntervalRow
					setting={ambientGlassInterval}
					when="“活动时”是氛围模式展开后的状态，“空闲时”是收起后的状态。"
				/>
			</div>
		{/if}
	</SettingsGroup>
</div>
