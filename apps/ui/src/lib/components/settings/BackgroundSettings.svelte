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
			{ type: 'image', label: 'Image', icon: Image },
			{ type: 'video', label: 'Video', icon: Video },
			{ type: 'transparent', label: 'Transparent', icon: SquareDashed }
		] as const
	).filter((t) => WINDOWS || t.type !== 'transparent');

	const MATERIALS = [
		{ material: 'frosted', label: 'Frosted', icon: RectangleHorizontal },
		{ material: 'glass', label: 'Liquid glass', icon: Droplets }
	] as const;

	const FITS = [
		{ fit: 'fill', label: 'Fill' },
		{ fit: 'fit', label: 'Fit' },
		{ fit: 'stretch', label: 'Stretch' }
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
			error = `Couldn't read ${file.name} as an image.`;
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

<SettingsGroup title="Background">
	{#if WINDOWS}
		<SettingsRow
			label="Widget material"
			description="Frosted widgets show the background below. Liquid glass, as Ambient, has no background: it blurs and bends the desktop behind the Edge."
		>
			<SegmentedControl
				name="Widget material"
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
				when="Active lasts 10 seconds after a touch or the pointer on the Edge. Idle is the rest of the time."
			/>
		{/if}
	{/if}
	{#if frosted}
		<SettingsRow label="Type" description="What shows behind the Edge's pages.">
			<SegmentedControl
				name="Background type"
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
				label={type === 'video' ? 'Video' : 'Image'}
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
						title="Change {type}"
						aria-label="Change {type}"
						disabled={reading}
						onclick={choose}
					>
						<FolderOpen />
					</Button>
					<Button
						variant="ghost"
						size="icon"
						title="Remove {type}"
						aria-label="Remove {type}"
						onclick={remove}
					>
						<Trash />
					</Button>
				{:else}
					<Button variant="outline" disabled={reading} onclick={choose}>
						{#if type === 'video'}<Video />Choose video{:else}<ImagePlus />{reading
								? 'Reading…'
								: 'Choose image'}{/if}
					</Button>
				{/if}
				<input bind:this={picker} type="file" accept="image/*" hidden onchange={pickImage} />
			</SettingsRow>
			{#if media}
				<SettingsRow label="Fit" description="Fill crops the edges. Fit shows all of it.">
					<SegmentedControl
						name="Fit"
						items={FITS}
						selected={(f) => f.fit === media.frame.current.fit}
						onpick={(f) => patch(media.frame, { fit: f.fit })}
					>
						{#snippet label(f)}{f.label}{/snippet}
					</SegmentedControl>
				</SettingsRow>
				<SettingsRow label="Zoom" for="{id}-zoom">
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
				<SettingsRow label="Blur" for="{id}-blur">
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
			label="Widget opacity"
			description="Below 1, the background shows through the widgets."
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
			label="Widget blur"
			description="Frosts the background seen through the widgets."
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
		{#if !frosted}
			The Edge shows the desktop, also an animated wallpaper such as Wallpaper Engine. Liquid glass
			reads the screen behind the Edge, so while it is on, the Edge does not show in screenshots or
			screen sharing.
		{:else if type === 'transparent'}
			The Edge shows the desktop wallpaper, also an animated one such as Wallpaper Engine. The
			desktop icons on that screen show too.
		{:else if media}
			Widgets showing a web page, such as URL and YouTube, stay opaque.
		{:else}
			With an image, a video or the desktop behind them, the widgets can let it show through them.
		{/if}
	{/snippet}
</SettingsGroup>
