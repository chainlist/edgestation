<script lang="ts">
	import Droplets from '@lucide/svelte/icons/droplets';
	import FolderOpen from '@lucide/svelte/icons/folder-open';
	import Image from '@lucide/svelte/icons/image';
	import ImagePlus from '@lucide/svelte/icons/image-plus';
	import Palette from '@lucide/svelte/icons/palette';
	import RectangleHorizontal from '@lucide/svelte/icons/rectangle-horizontal';
	import SquareDashed from '@lucide/svelte/icons/square-dashed';
	import Trash from '@lucide/svelte/icons/trash';
	import Video from '@lucide/svelte/icons/video';
	import { open } from '@tauri-apps/plugin-dialog';
	import EdgePreview from '#lib/components/settings/EdgePreview.svelte';
	import GlassIntervalRow from '#lib/components/settings/GlassIntervalRow.svelte';
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import SegmentedControl from '#lib/components/settings/controls/SegmentedControl.svelte';
	import SliderInput from '#lib/components/settings/controls/SliderInput.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { XENEON_EDGE } from '#lib/layout/grid.ts';
	import { WINDOWS } from '#lib/platform.ts';
	import { patch } from '#lib/state/persisted.svelte.ts';
	import {
		backgroundBlur,
		backgroundImage,
		backgroundImageFrame,
		backgroundMedia,
		backgroundType,
		backgroundVideo,
		backgroundVideoFrame,
		pages,
		theme,
		widgetBlur,
		liquidCards,
		widgetMaterial,
		edgeGlassInterval,
		widgetOpacity
	} from '#lib/state/settings.svelte.ts';
	import { edgeMonitorSize } from '#lib/tauri/edge-window.ts';
	import { DEFAULT_FRAME, MAX_ZOOM, readBackground } from '#lib/theme/background.ts';

	const TYPES = (
		[
			{ type: 'color', label: 'Color', icon: Palette },
			{ type: 'image', label: '图片', icon: Image },
			{ type: 'video', label: '视频', icon: Video },
			{ type: 'transparent', label: '透明', icon: SquareDashed }
		] as const
	).filter((t) => WINDOWS || t.type !== 'transparent');

	const MATERIALS = [
		{ material: 'frosted', label: '毛玻璃', icon: RectangleHorizontal },
		{ material: 'glass', label: '液态玻璃', icon: Droplets }
	] as const;

	const FITS = [
		{ fit: 'fill', label: '填充' },
		{ fit: 'fit', label: '适应' },
		{ fit: 'stretch', label: '拉伸' }
	] as const;

	// The formats that WebView2 plays. Another web view may refuse some, and the preview says so.
	const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'webm', 'mov', 'mkv'];

	const id = $props.id();
	const type = $derived(backgroundType.current);
	const media = $derived(backgroundMedia());
	const videoName = $derived(backgroundVideo.current?.split(/[\\/]/).pop());
	const frosted = $derived(!liquidCards());

	let picker = $state<HTMLInputElement>();
	let reading = $state(false);
	let error = $state<string>();

	async function pickImage() {
		const file = picker?.files?.[0];
		if (!picker || !file) return;
		// Clear the value, so the same file again still counts as a change.
		picker.value = '';
		reading = true;
		error = undefined;
		const screen = await edgeMonitorSize().catch((e: unknown) => void console.error(e));
		try {
			backgroundImage.current = await readBackground(file, screen ?? XENEON_EDGE);
			backgroundImageFrame.current = DEFAULT_FRAME;
		} catch (e) {
			console.error(e);
			error = `无法将 ${file.name} 作为图片读取。`;
		} finally {
			reading = false;
		}
	}

	async function pickVideo() {
		const path = await open({ filters: [{ name: 'Videos', extensions: VIDEO_EXTENSIONS }] });
		if (!path) return;
		error = undefined;
		backgroundVideo.current = path;
		backgroundVideoFrame.current = DEFAULT_FRAME;
	}

	const choose = () => (type === 'video' ? void pickVideo().catch(console.error) : picker?.click());

	function remove() {
		error = undefined;
		if (type === 'video') backgroundVideo.current = null;
		else backgroundImage.current = null;
	}
</script>

<SettingsGroup title="背景">
	{#if WINDOWS}
		<SettingsRow
			label="小部件材质"
			description="毛玻璃会透出下方背景；液态玻璃（与氛围模式相同）没有固定背景，而是模糊并折射副屏后面的桌面。"
		>
			<SegmentedControl
				name="小部件材质"
				items={MATERIALS}
				selected={(m) => m.material === widgetMaterial.current}
				onpick={(m) => (widgetMaterial.current = m.material)}
			>
				{#snippet label(m)}<m.icon />{m.label}{/snippet}
			</SegmentedControl>
		</SettingsRow>
		{#if !frosted}
			<GlassIntervalRow
				setting={edgeGlassInterval}
				when="“活动时”指触摸副屏或将鼠标停在副屏上之后的 10 秒内，其余时间为“空闲时”。"
			/>
		{/if}
	{/if}
	{#if frosted}
		<SettingsRow label="类型" description="副屏页面后面显示的内容。">
			<SegmentedControl
				name="背景类型"
				items={TYPES}
				selected={(t) => t.type === type}
				onpick={(t) => {
					error = undefined;
					backgroundType.current = t.type;
				}}
			>
				{#snippet label(t)}<t.icon />{t.label}{/snippet}
			</SegmentedControl>
		</SettingsRow>
		{#if type === 'image' || type === 'video'}
			<SettingsRow
				label={type === 'video' ? '视频' : '图片'}
				description={media
					? `${type === 'video' ? `${videoName}, without sound. ` : ''}Drag the preview to choose the part that shows.`
					: undefined}
				{error}
			>
				{#if media}
					<EdgePreview
						src={media.src}
						video={media.video}
						frame={media.frame.current}
						blur={backgroundBlur.current}
						opacity={widgetOpacity.current}
						widgetBlur={widgetBlur.current}
						radius={theme.current.radius}
						page={pages.current[0]}
						onmove={(position) => patch(media.frame, position)}
						onerror={() =>
							(error = `Couldn't play ${videoName}. The file may have moved, or its format does not play here.`)}
					/>
					<Button
						variant="ghost"
						size="icon"
						title="更换{type}"
						aria-label="更换{type}"
						disabled={reading}
						onclick={choose}
					>
						<FolderOpen />
					</Button>
					<Button
						variant="ghost"
						size="icon"
						title="移除{type}"
						aria-label="移除{type}"
						onclick={remove}
					>
						<Trash />
					</Button>
				{:else}
					<Button variant="outline" disabled={reading} onclick={choose}>
						{#if type === 'video'}<Video />选择视频{:else}<ImagePlus />{reading
								? '读取中…'
								: '选择图片'}{/if}
					</Button>
				{/if}
				<input bind:this={picker} type="file" accept="image/*" hidden onchange={pickImage} />
			</SettingsRow>
			{#if media}
				<SettingsRow label="缩放方式" description="“填充”会裁掉画面边缘，“适应”会显示完整画面。">
					<SegmentedControl
						name="缩放方式"
						items={FITS}
						selected={(f) => f.fit === media.frame.current.fit}
						onpick={(f) => patch(media.frame, { fit: f.fit })}
					>
						{#snippet label(f)}{f.label}{/snippet}
					</SegmentedControl>
				</SettingsRow>
				<SettingsRow label="缩放" for="{id}-zoom">
					<SliderInput
						id="{id}-zoom"
						value={media.frame.current.zoom}
						min={1}
						max={MAX_ZOOM}
						step={0.05}
						format={(v) => `${v.toFixed(2)}×`}
						onchange={(zoom) => patch(media.frame, { zoom })}
					/>
				</SettingsRow>
				<SettingsRow label="模糊" for="{id}-blur">
					<SliderInput
						id="{id}-blur"
						value={backgroundBlur.current}
						min={0}
						max={1}
						step={0.05}
						format={(v) => v.toFixed(2)}
						onchange={(blur) => (backgroundBlur.current = blur)}
					/>
				</SettingsRow>
			{/if}
		{/if}
	{/if}
	{#if frosted && (media || type === 'transparent')}
		<SettingsRow
			label="小部件不透明度"
			description="小于 1 时，背景会透过小部件显示出来。"
			for="{id}-widget-opacity"
		>
			<SliderInput
				id="{id}-widget-opacity"
				value={widgetOpacity.current}
				min={0}
				max={1}
				step={0.05}
				format={(v) => v.toFixed(2)}
				onchange={(opacity) => (widgetOpacity.current = opacity)}
			/>
		</SettingsRow>
	{/if}
	{#if frosted && media}
		<SettingsRow
			label="小部件模糊"
			description="让透过小部件看到的背景呈现磨砂效果。"
			for="{id}-widget-blur"
		>
			<SliderInput
				id="{id}-widget-blur"
				value={widgetBlur.current}
				min={0}
				max={1}
				step={0.05}
				format={(v) => v.toFixed(2)}
				disabled={widgetOpacity.current >= 1}
				onchange={(blur) => (widgetBlur.current = blur)}
			/>
		</SettingsRow>
	{/if}
	{#snippet note()}
		{#if !frosted}副屏显示桌面（也可以是 Wallpaper Engine 等动态壁纸）。液态玻璃会读取副屏后面的画面，因此开启时副屏不会出现在截图或屏幕共享中。{:else if type === 'transparent'}副屏显示桌面壁纸（也可以是 Wallpaper Engine 等动态壁纸），该屏幕上的桌面图标也会显示出来。{:else if media}显示网页的小部件（如网页和 YouTube）会保持不透明。{:else}当背景是图片、视频或桌面时，小部件可以透出后面的背景。{/if}
	{/snippet}
</SettingsGroup>
