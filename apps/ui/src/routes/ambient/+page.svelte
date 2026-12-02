<!--
	Ambient on the main screen (Rust `app_windows/ambient.rs`). Closed, it shows the closed widget of
	the open page. When the pointer rests on it, it opens and shows the pages, like the Edge. The
	window has the size of open Ambient, and the host clips it to the shape.
-->
<script lang="ts">
	import PageCarousel from '#lib/components/edge/PageCarousel.svelte';
	import WidgetHost from '#lib/components/edge/WidgetHost.svelte';
	import { AMBIENT } from '#lib/layout/ambient.ts';
	import { ambientPages, theme } from '#lib/state/settings.svelte.ts';
	import { clipAmbient, setAmbientVisible } from '#lib/tauri/ambient.ts';
	import { watchFullscreenApp } from '#lib/tauri/fullscreen.ts';
	import { themeStyle } from '#lib/theme/vars.ts';
	import { createPause, setFrozen } from '#lib/widgets/api/timers.ts';

	/** The size of closed Ambient, in CSS pixels. Open, it fills the window. */
	const CLOSED = AMBIENT.closed;
	/**
	 * The radius of the inward curves that join Ambient to the top edge, in CSS pixels. They sit
	 * outside the shape, so open Ambient is this much narrower than the window on each side.
	 */
	const EAR = AMBIENT.ear;
	/** The sizes that the styles below use. */
	const SHAPE = [
		`--closed-width:${CLOSED.width}px`,
		`--closed-height:${CLOSED.height}px`,
		`--closed-radius:${CLOSED.radius}px`,
		`--open-radius:${AMBIENT.open.radius}px`,
		`--ear:${EAR}px`
	].join(';');
	/** The time in ms that the pointer rests on Ambient before it opens. */
	const OPEN_DELAY = 150;
	/** The time in ms that the pointer stays away before Ambient closes. */
	const CLOSE_DELAY = 400;
	/** Touch has no hover. When a touch opened Ambient, it closes after this time in ms. */
	const TOUCH_CLOSE_DELAY = 5000;

	const closedRect = () => ({
		x: (innerWidth - CLOSED.width) / 2 - EAR,
		y: 0,
		width: CLOSED.width + 2 * EAR,
		height: CLOSED.height
	});

	// Ambient is black in the two themes, so its widgets always get the dark colors.
	const style = $derived(themeStyle({ ...theme.current, mode: 'dark' }));

	/** The index of the page that open Ambient shows. Closed Ambient shows its closed widget. */
	let shown = $state(0);
	const pages = $derived(ambientPages.current);
	const closedItem = $derived(pages[Math.min(shown, pages.length - 1)]?.closed);

	let open = $state(false);
	/** The state that the last call to `setOpen` asked for. */
	let wanted = false;
	let timer: ReturnType<typeof setTimeout> | undefined;

	// The closed widget waits while Ambient is open. The pages wait while it is closed (see
	// PageCarousel).
	const closedPause = createPause(false);
	$effect(() => closedPause.set(open));

	async function setOpen(value: boolean) {
		wanted = value;
		// The window must take the whole open shape before Ambient grows.
		if (value) await clipAmbient({ x: 0, y: 0, width: innerWidth, height: innerHeight });
		if (wanted === value) open = value;
	}

	/** Opens or closes Ambient after `ms`, unless an other pointer event comes first. */
	function after(ms: number, value: boolean) {
		clearTimeout(timer);
		timer = setTimeout(() => void setOpen(value).catch(console.error), ms);
	}

	function enter(event: PointerEvent) {
		clearTimeout(timer);
		if (!open) after(event.pointerType === 'touch' ? 0 : OPEN_DELAY, true);
	}

	function leave(event: PointerEvent) {
		after(event.pointerType === 'touch' ? TOUCH_CLOSE_DELAY : CLOSE_DELAY, false);
	}

	/** Gives the space around closed Ambient back to the windows below, once it is closed. */
	function closed(event: TransitionEvent) {
		if (event.target === event.currentTarget && event.propertyName === 'height' && !open) {
			clipAmbient(closedRect()).catch(console.error);
		}
	}

	// While another app is full screen, Ambient hides and its widgets stop. It shows only after
	// the first clip, so the transparent window never takes the clicks around it.
	$effect(() => {
		const clipped = clipAmbient(closedRect());
		return watchFullscreenApp((fullscreen) => {
			setFrozen(fullscreen);
			if (fullscreen) {
				clearTimeout(timer);
				wanted = open = false;
				clipAmbient(closedRect()).catch(console.error);
			}
			clipped.then(() => setAmbientVisible(!fullscreen)).catch(console.error);
		});
	});
</script>

<div
	class={['ambient dark', open && 'open']}
	style="{style};{SHAPE}"
	role="presentation"
	onpointerenter={enter}
	onpointerleave={leave}
	onclick={() => !open && after(0, true)}
	ontransitionend={closed}
>
	<div class="body">
		<!-- The pointer opens Ambient, so the closed widget never gets clicks (`api.surface`). -->
		<div class="closed" inert>
			{#if closedItem}
				<WidgetHost item={closedItem} pause={closedPause} surface="pill" />
			{/if}
		</div>
		<div class="opened" inert={!open}>
			<PageCarousel
				{pages}
				direction="horizontal"
				transition="slide"
				paused={!open}
				onturn={(index) => (shown = index)}
			/>
		</div>
	</div>
</div>

<style>
	/* The window is transparent, so only Ambient shows. */
	:global(html:has(.ambient)),
	:global(body:has(.ambient)) {
		overflow: hidden;
		background: transparent;
	}

	.ambient {
		position: fixed;
		top: 0;
		left: 50%;
		width: var(--closed-width);
		height: var(--closed-height);
		translate: -50% 0;
		color: var(--card-foreground);
		cursor: default;
		user-select: none;
		/* The cards of open Ambient are a little lighter than the black. */
		--widget-opacity: 60%;
		--morph: 0.3s cubic-bezier(0.4, 0, 0.2, 1);
		transition:
			width var(--morph),
			height var(--morph);
	}

	.ambient.open {
		width: calc(100vw - 2 * var(--ear));
		height: 100vh;
		--morph: 0.4s cubic-bezier(0.22, 1, 0.36, 1);
	}

	/* The inward curves on the left and the right of the top edge. A circle at the far bottom
	   corner of each square cuts the curve out of the black. */
	.ambient::before,
	.ambient::after {
		position: absolute;
		top: 0;
		width: var(--ear);
		height: var(--ear);
		content: '';
	}

	.ambient::before {
		right: 100%;
		background: radial-gradient(
			circle at 0 100%,
			transparent calc(var(--ear) - 0.75px),
			black var(--ear)
		);
	}

	.ambient::after {
		left: 100%;
		background: radial-gradient(
			circle at 100% 100%,
			transparent calc(var(--ear) - 0.75px),
			black var(--ear)
		);
	}

	.body {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: 0 0 var(--closed-radius) var(--closed-radius);
		background: black;
		transition: border-radius var(--morph);
	}

	.open .body {
		border-radius: 0 0 var(--open-radius) var(--open-radius);
	}

	/* The two contents keep their final size, and Ambient reveals them as it grows. */
	.closed,
	.opened {
		position: absolute;
		top: 0;
		left: 50%;
		translate: -50% 0;
		transition: opacity 0.15s;
	}

	.closed {
		width: var(--closed-width);
		height: var(--closed-height);
	}

	.opened {
		width: calc(100vw - 2 * var(--ear));
		height: 100vh;
		opacity: 0;
	}

	.open .closed {
		opacity: 0;
	}

	.open .opened {
		opacity: 1;
		transition: opacity 0.25s 0.1s;
	}
</style>
