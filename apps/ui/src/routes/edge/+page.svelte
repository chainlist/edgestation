<script lang="ts">
	import Snowflake from '@lucide/svelte/icons/snowflake';
	import { SvelteSet } from 'svelte/reactivity';
	import AmbientIntro from '#lib/components/edge/AmbientIntro.svelte';
	import BanNotice from '#lib/components/edge/BanNotice.svelte';
	import CommunityIntro from '#lib/components/edge/CommunityIntro.svelte';
	import EdgeBackground from '#lib/components/edge/EdgeBackground.svelte';
	import EdgeGlass from '#lib/components/edge/EdgeGlass.svelte';
	import PageCarousel from '#lib/components/edge/PageCarousel.svelte';
	import UpdatePrompt from '#lib/components/edge/UpdatePrompt.svelte';
	import { setGlassCards } from '#lib/glass/cards.ts';
	import { resolveShortcuts, type ShortcutAction } from '#lib/shortcuts/actions.ts';
	import {
		backgroundBlur,
		backgroundMedia,
		edgeSeeThrough,
		display,
		edgeGlassInterval,
		freezeOnFullscreen,
		pageDirection,
		pages,
		pageTransition,
		shortcuts,
		shortcutsFailed,
		theme,
		widgetBlur,
		liquidCards,
		widgetOpacity
	} from '#lib/state/settings.svelte.ts';
	import { widgetGlassStyle } from '#lib/theme/background.ts';
	import { bringEdgeToFront, placeEdgeWindow, setEdgeVisible } from '#lib/tauri/edge-window.ts';
	import { onReloadRequest, onShowPageRequest } from '#lib/tauri/events.ts';
	import { giveMouseBackAfterTouch } from '#lib/tauri/cursor.ts';
	import { lendFocusToTextFields } from '#lib/tauri/focus.ts';
	import { watchFullscreenApp } from '#lib/tauri/fullscreen.ts';
	import { bindShortcuts } from '#lib/tauri/shortcuts.ts';
	import { setFrozen } from '#lib/widgets/api/timers.ts';
	import { watchWidgetChanges } from '#lib/widgets/revisions.svelte.ts';
	import { overlay } from '#lib/widgets/webview/motion.ts';

	let hidden = $state(false);
	$effect(() => {
		placeEdgeWindow(display.current.monitor)
			.then(() => setEdgeVisible())
			.then((shows) => (hidden = !shows))
			.catch(console.error);
	});

	async function toggleEdge() {
		const shows = await setEdgeVisible(hidden);
		if (shows) await bringEdgeToFront();
		hidden = !shows;
	}

	$effect(() => onReloadRequest(() => location.reload()));

	$effect(() => watchWidgetChanges());

	// The keyboard stays with the app in front, also a game. Only a touched text field takes it.
	$effect(lendFocusToTextFields);

	$effect(giveMouseBackAfterTouch);

	// A widget that takes a drop cancels `dragover` before this listener runs.
	$effect(() => {
		const refuse = (event: DragEvent) => {
			if (event.defaultPrevented) return;
			event.preventDefault();
			if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
		};
		window.addEventListener('dragover', refuse);
		return () => window.removeEventListener('dragover', refuse);
	});

	let carousel: ReturnType<typeof PageCarousel>;
	const run: Record<ShortcutAction, () => void> = {
		previousPage: () => carousel.turn(-1),
		nextPage: () => carousel.turn(1),
		goToPage: () => carousel.find(),
		bringToFront: () => void bringEdgeToFront().catch(console.error),
		toggleEdge: () => void toggleEdge().catch(console.error)
	};
	$effect(() =>
		bindShortcuts(
			resolveShortcuts(shortcuts.current),
			(action) => run[action](),
			(failed) => {
				const before = shortcutsFailed.current;
				if (failed.length !== before.length || failed.some((a) => !before.includes(a))) {
					shortcutsFailed.current = failed;
				}
			}
		)
	);

	$effect(() => onShowPageRequest((id) => carousel.show(id)));

	let frozen = $state(false);
	$effect(() => {
		if (!freezeOnFullscreen.current) return;
		const stop = watchFullscreenApp((fullscreen) => (frozen = fullscreen));
		return () => {
			stop();
			frozen = false;
		};
	});
	const still = $derived(frozen || hidden);
	$effect(() => {
		setFrozen(still);
		document.documentElement.classList.toggle('frozen', still);
	});

	const seeThrough = $derived(edgeSeeThrough());
	const media = $derived(seeThrough ? undefined : backgroundMedia());
	$effect(() => {
		document.body.classList.toggle('bg-transparent', seeThrough);
	});

	// A backdrop filter can not blur the desktop, so the cards are not frosted over it.
	const glass = $derived(
		media || seeThrough
			? widgetGlassStyle(widgetOpacity.current, seeThrough ? 0 : widgetBlur.current)
			: undefined
	);

	const cards = new SvelteSet<HTMLElement>();
	let glassFailed = $state(false);
	const liquid = $derived(liquidCards() && !glassFailed);
	setGlassCards({
		get on() {
			return liquid;
		},
		add(card) {
			cards.add(card);
			return () => cards.delete(card);
		}
	});

	// A touch inside a widget frame does not reach this page. The pointer over the frame does.
	const IDLE_MS = 10_000;
	const INPUTS = ['pointerdown', 'pointerover', 'wheel'] as const;
	let busy = $state(true);
	$effect(() => {
		if (!liquid) return;
		let timer = setTimeout(() => (busy = false), IDLE_MS);
		const input = () => {
			busy = true;
			clearTimeout(timer);
			timer = setTimeout(() => (busy = false), IDLE_MS);
		};
		const options = { capture: true, passive: true };
		for (const name of INPUTS) document.addEventListener(name, input, options);
		return () => {
			clearTimeout(timer);
			for (const name of INPUTS) document.removeEventListener(name, input, options);
		};
	});
	const glassInterval = $derived(
		busy ? edgeGlassInterval.current.active : edgeGlassInterval.current.idle
	);
</script>

<main
	class={['relative h-screen w-screen overflow-hidden select-none', !seeThrough && 'bg-background']}
	style={glass}
>
	<!-- Before the pages, because they are also positioned and come after it. -->
	{#if media}
		<EdgeBackground
			src={media.src}
			video={media.video}
			frame={media.frame.current}
			blur={backgroundBlur.current}
			playing={!still}
		/>
	{/if}
	{#if liquid}
		<EdgeGlass
			{cards}
			live={!still}
			interval={glassInterval}
			tone={theme.current.mode}
			onfail={() => (glassFailed = true)}
		/>
	{/if}
	<PageCarousel
		bind:this={carousel}
		pages={pages.current}
		direction={pageDirection.current}
		transition={pageTransition.current}
	/>
	{#if frozen}
		<!-- Web views draw above the page, so they leave a hole for the badge (see `overlay`). -->
		<div
			{@attach overlay}
			class="fixed top-0 right-0 flex items-center gap-3 rounded-bl-xl bg-primary px-4 py-1.5 text-lg font-medium text-primary-foreground shadow-lg"
		>
			<Snowflake class="size-5" />Paused
		</div>
	{/if}
	<AmbientIntro />
	<CommunityIntro />
	<UpdatePrompt />
	<BanNotice />
</main>
