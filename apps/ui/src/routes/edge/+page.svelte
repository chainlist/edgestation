<script lang="ts">
	import Snowflake from '@lucide/svelte/icons/snowflake';
	import AmbientIntro from '#lib/components/edge/AmbientIntro.svelte';
	import BanNotice from '#lib/components/edge/BanNotice.svelte';
	import CommunityIntro from '#lib/components/edge/CommunityIntro.svelte';
	import EdgeBackground from '#lib/components/edge/EdgeBackground.svelte';
	import PageCarousel from '#lib/components/edge/PageCarousel.svelte';
	import UpdatePrompt from '#lib/components/edge/UpdatePrompt.svelte';
	import { resolveShortcuts, type ShortcutAction } from '#lib/shortcuts/actions.ts';
	import {
		backgroundBlur,
		backgroundMedia,
		backgroundType,
		display,
		freezeOnFullscreen,
		pageDirection,
		pages,
		pageTransition,
		shortcuts,
		shortcutsFailed,
		widgetBlur,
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

	// Its shortcut hides the Edge and shows it again. After a reload, the Edge is as it was.
	let hidden = $state(false);
	$effect(() => {
		placeEdgeWindow(display.current.monitor)
			.then(() => setEdgeVisible())
			.then((shows) => (hidden = !shows))
			.catch(console.error);
	});

	/** Hides the Edge, or shows it again above the windows that can cover it. */
	async function toggleEdge() {
		const shows = await setEdgeVisible(hidden);
		if (shows) await bringEdgeToFront();
		hidden = !shows;
	}

	$effect(() => onReloadRequest(() => location.reload()));

	$effect(() => watchWidgetChanges());

	// The keyboard stays with the app in front, also a game. Only a touched text field takes it.
	$effect(lendFocusToTextFields);

	// A touch moves the mouse pointer onto the Edge on Windows. The host puts it back.
	$effect(giveMouseBackAfterTouch);

	// A file or link that the user drags in from another app opens in place of the Edge page if
	// no element takes it. A widget that takes a drop cancels `dragover` before this listener runs.
	$effect(() => {
		const refuse = (event: DragEvent) => {
			if (event.defaultPrevented) return;
			event.preventDefault();
			if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
		};
		window.addEventListener('dragover', refuse);
		return () => window.removeEventListener('dragover', refuse);
	});

	// Shortcuts work from any app, because the Edge is almost never the focused window. Settings
	// shows the shortcuts that another app has.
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

	// A page tab picked in Settings > Edge > Pages turns the Edge to that page. It stays there after.
	$effect(() => onShowPageRequest((id) => carousel.show(id)));

	// When another app is full screen, widget timers and animations stop until it leaves full
	// screen. A touch on the Edge does not change this.
	let frozen = $state(false);
	$effect(() => {
		if (!freezeOnFullscreen.current) return;
		const stop = watchFullscreenApp((fullscreen) => (frozen = fullscreen));
		return () => {
			stop();
			frozen = false;
		};
	});
	// When the Edge is hidden, nobody sees the widgets. They stop to, but without the Paused badge.
	// The background video stops with them.
	const still = $derived(frozen || hidden);
	$effect(() => {
		setFrozen(still);
		document.documentElement.classList.toggle('frozen', still);
	});

	const media = $derived(backgroundMedia());
	// The window and the page have no color, so the desktop shows (see `setWindowBackground`).
	const seeThrough = $derived(backgroundType.current === 'transparent');
	$effect(() => {
		document.body.classList.toggle('bg-transparent', seeThrough);
	});

	// All widget cards read these values (WidgetSlot). They apply only over an image, a video or the
	// desktop. On the plain color nothing shows through, so the cards stay opaque. A backdrop filter
	// can not blur the desktop, so the cards are not frosted over it.
	const glass = $derived(
		media || seeThrough
			? widgetGlassStyle(widgetOpacity.current, seeThrough ? 0 : widgetBlur.current)
			: undefined
	);
</script>

<main
	class={['relative h-screen w-screen overflow-hidden select-none', !seeThrough && 'bg-background']}
	style={glass}
>
	<!-- The background is behind the pages, because they are also positioned and come after it.
	     It shows betwen the widgets and on empty cells, and stays in place when the pages slide. -->
	{#if media}
		<EdgeBackground
			src={media.src}
			video={media.video}
			frame={media.frame.current}
			blur={backgroundBlur.current}
			playing={!still}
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
	<!-- The cards share a layer, so a later one covers an earlier one: an update or a ban comes
	     before the introductions. The community card waits for the Ambient card itself. -->
	<AmbientIntro />
	<CommunityIntro />
	<UpdatePrompt />
	<BanNotice />
</main>
