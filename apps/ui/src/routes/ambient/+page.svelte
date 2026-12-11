<!--
	Ambient on the main screen (Rust `app_windows/ambient.rs`). Closed, it shows the closed widget of
	the open page. When the pointer rests on it, it opens and shows the pages, like the Edge. The
	window has room for open Ambient and the shadow of its glass, and the host clips it to the shape.
	Ambient is a notch that hangs from the top edge, or a pill a little below it. Either is plain
	black, or liquid glass (AmbientGlass) that blurs and bends what is behind it.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import AmbientGlass from '#lib/components/ambient/AmbientGlass.svelte';
	import PageCarousel from '#lib/components/edge/PageCarousel.svelte';
	import { turnPage } from '#lib/components/edge/turn-page.ts';
	import WidgetHost from '#lib/components/edge/WidgetHost.svelte';
	import type { GlassTone } from '#lib/glass/tone.ts';
	import { AMBIENT } from '#lib/layout/ambient.ts';
	import {
		ambientAppearance,
		ambientAutoTurn,
		ambientAutoTurnSeconds,
		ambientGlassInterval,
		ambientGlassTone,
		ambientHideOnFullscreen,
		ambientPageDirection,
		ambientPages,
		ambientPageTransition,
		ambientShape,
		theme
	} from '#lib/state/settings.svelte.ts';
	import { clipAmbient, setAmbientVisible } from '#lib/tauri/ambient.ts';
	import { onReloadRequest, onShowPageRequest } from '#lib/tauri/events.ts';
	import { watchFullscreenApp } from '#lib/tauri/fullscreen.ts';
	import { themeStyle } from '#lib/theme/vars.ts';
	import { createPause, setFrozen } from '#lib/widgets/api/timers.ts';
	import { aboutToMove, setPagesShown } from '#lib/widgets/webview/motion.ts';

	/** The sizes of closed and open Ambient, in CSS pixels. */
	const CLOSED = AMBIENT.closed;
	const OPEN = AMBIENT.open;
	/**
	 * The radius of the inward curves that join Ambient to the top edge, in CSS pixels. They sit
	 * outside the shape, beside it.
	 */
	const EAR = AMBIENT.ear;
	/** The pill floats below the top edge instead, with no curves, and closed it is round. */
	const PILL = AMBIENT.pill;
	/** The sizes that the styles below use. */
	const SHAPE = [
		`--closed-width:${CLOSED.width}px`,
		`--closed-height:${CLOSED.height}px`,
		`--closed-radius:${CLOSED.radius}px`,
		`--open-width:${OPEN.width}px`,
		`--open-height:${OPEN.height}px`,
		`--open-radius:${OPEN.radius}px`,
		`--ear:${EAR}px`,
		`--pill-gap:${PILL.gap}px`,
		`--pill-closed-radius:${PILL.closedRadius}px`
	].join(';');
	/** The time in ms that the pointer rests on Ambient before it opens. */
	const OPEN_DELAY = 150;
	/** The time in ms that the pointer stays away before Ambient closes. */
	const CLOSE_DELAY = 400;
	/** Touch has no hover. When a touch opened Ambient, it closes after this time in ms. */
	const TOUCH_CLOSE_DELAY = 5000;

	/**
	 * The part of the window that shows Ambient, top center: the notch with its curves, or the pill
	 * with the gap above it. The gap takes the pointer too, so a throw to the top edge opens it.
	 */
	const shapeRect = ({ width, height }: { width: number; height: number }) => {
		const side = pill ? 0 : EAR;
		const top = pill ? PILL.gap : 0;
		return {
			x: (innerWidth - width) / 2 - side,
			y: 0,
			width: width + 2 * side,
			height: top + height
		};
	};
	const closedRect = () => shapeRect(CLOSED);
	// Open liquid glass takes the whole window for its shadow, and to grow a little past its size.
	const openRect = () =>
		glass ? { x: 0, y: 0, width: innerWidth, height: innerHeight } : shapeRect(OPEN);

	/** The body of Ambient. Liquid glass follows its shape. */
	let ambient = $state<HTMLElement>();
	/** True when the web view could not draw the glass. Ambient is then plain until a reload. */
	let glassFailed = $state(false);
	const glass = $derived(ambientAppearance.current === 'glass' && !glassFailed);
	const pill = $derived(ambientShape.current === 'pill');
	/**
	 * The tone of the glass: milky glass shows dark text. With the Automatic setting, the glass
	 * turns milky over a bright backdrop.
	 */
	let glassTone = $state<GlassTone>('dark');

	// Ambient is black in the two themes, so its widgets get the dark colors, unless the glass is
	// milky.
	const mode = $derived(glass && glassTone === 'light' ? 'light' : 'dark');
	const style = $derived(themeStyle({ ...theme.current, mode }));

	/** The index of the page that open Ambient shows. Closed Ambient shows its closed widget. */
	let shown = $state(0);
	/** The side of the page that turned in: 1 if it is after the page before, -1 if before. */
	let side = $state(1);
	const pages = $derived(ambientPages.current);
	const shownPage = $derived(pages[Math.min(shown, pages.length - 1)]);

	function turned(index: number) {
		side = Math.sign(index - shown) || side;
		shown = index;
	}

	/** Closed Ambient turns from one closed widget to the next as open Ambient turns its pages. */
	const turn = (side: number) => ({
		side,
		direction: ambientPageDirection.current,
		transition: ambientPageTransition.current
	});

	let open = $state(false);
	/**
	 * True while another app is full screen and the setting hides Ambient for it. Ambient is then
	 * hidden.
	 */
	let hidden = $state(false);
	/** The state that the last call to `setOpen` asked for. */
	let wanted = false;
	let timer: ReturnType<typeof setTimeout> | undefined;

	// Reload Edge in Settings reloads Ambient too. The new page clips the window to closed Ambient.
	$effect(() => onReloadRequest(() => location.reload()));

	// A page tab picked in Settings > Ambient > Pages turns Ambient to that page, as on the Edge.
	// Closed, Ambient then shows the closed widget of that page.
	let carousel: ReturnType<typeof PageCarousel>;
	$effect(() => onShowPageRequest((id) => carousel.show(id)));

	// With Turn automatically on, closed Ambient goes to the next page after a while. Each new page,
	// whatever turned it, starts the wait again. Open or hidden, Ambient waits.
	$effect(() => {
		if (!ambientAutoTurn.current || open || hidden || pages.length < 2) return;
		void shown;
		const wait = setTimeout(
			() => void carousel.turn(1)?.catch(console.error),
			ambientAutoTurnSeconds.current * 1000
		);
		return () => clearTimeout(wait);
	});

	// The closed widget waits while Ambient is open. The pages wait while it is closed (see
	// PageCarousel), and they are hidden once they faded out, like a page that is not shown.
	const closedPause = createPause(false);
	$effect(() => closedPause.set(open));

	/** True when Ambient stopped growing or shrinking. */
	let settled = $state(true);
	// Native views (`api.webview`) cannot fade, grow or shrink with Ambient. They hide from the time
	// it starts to close until it is open again (see `motion.ts`).
	$effect(() => setPagesShown(open && settled));

	async function setOpen(value: boolean) {
		wanted = value;
		// The window must take the whole open shape before Ambient grows.
		if (value) await clipAmbient(openRect());
		if (wanted === value) open = value;
	}

	// The pill has another shape, and open liquid glass needs more room, so a change of either
	// clips again.
	$effect(() => {
		void [glass, pill];
		clipAmbient(untrack(() => open) ? openRect() : closedRect()).catch(console.error);
	});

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
		// Ambient can close soon. Visible native views take their picture now, so they can hide at
		// once when it starts to close.
		if (open) aboutToMove();
	}

	/** True for the change of height of Ambient, as it opens or closes. */
	const morph = (event: TransitionEvent) =>
		event.target === event.currentTarget && event.propertyName === 'height';

	/**
	 * Ambient stopped growing or shrinking. Once it is closed, it gives the space around it back to
	 * the windows below.
	 */
	function morphed(event: TransitionEvent) {
		if (!morph(event)) return;
		settled = true;
		if (!open) clipAmbient(closedRect()).catch(console.error);
	}

	/**
	 * The first clip of the window. Ambient shows only after it, so the transparent window never
	 * takes the clicks around it.
	 */
	let firstClip: Promise<void> | undefined;

	// While another app is full screen, Ambient hides and its widgets stop, unless the user turned
	// that off in Settings > Ambient > Display.
	$effect(() => {
		firstClip ??= untrack(() => clipAmbient(closedRect()));
		const clipped = firstClip;
		const show = (visible: boolean) =>
			void clipped.then(() => setAmbientVisible(visible)).catch(console.error);
		if (!ambientHideOnFullscreen.current) {
			show(true);
			return;
		}
		const stop = watchFullscreenApp((fullscreen) => {
			hidden = fullscreen;
			setFrozen(fullscreen);
			if (fullscreen) {
				clearTimeout(timer);
				wanted = open = false;
				clipAmbient(closedRect()).catch(console.error);
			}
			show(!fullscreen);
		});
		return () => {
			stop();
			hidden = false;
			setFrozen(false);
		};
	});
</script>

{#if glass && ambient}
	<AmbientGlass
		target={ambient}
		shape={ambientShape.current}
		toneSetting={ambientGlassTone.current}
		interval={open ? ambientGlassInterval.current.active : ambientGlassInterval.current.idle}
		onfail={() => (glassFailed = true)}
		bind:tone={glassTone}
	/>
{/if}

<div
	bind:this={ambient}
	class={['ambient', mode, open && 'open', pill && 'pill', glass && 'glass']}
	style="{style};{SHAPE}"
	role="presentation"
	onpointerenter={enter}
	onpointerleave={leave}
	onclick={() => !open && after(0, true)}
	ontransitionrun={(event) => morph(event) && (settled = false)}
	ontransitionend={morphed}
>
	<div class="body">
		<!-- The pointer opens Ambient, so the closed widget never gets clicks (`api.surface`). -->
		<div class="closed" inert>
			{#key shownPage?.id}
				<div class="closed-page" in:turnPage={turn(side)} out:turnPage={turn(-side)}>
					{#if shownPage?.closed}
						<WidgetHost item={shownPage.closed} pause={closedPause} surface="ambient" />
					{/if}
				</div>
			{/key}
		</div>
		<div class="opened" inert={!open}>
			<PageCarousel
				bind:this={carousel}
				{pages}
				direction={ambientPageDirection.current}
				transition={ambientPageTransition.current}
				compact
				paused={!open}
				onturn={turned}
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
		width: var(--open-width);
		height: var(--open-height);
		--morph: 0.4s cubic-bezier(0.22, 1, 0.36, 1);
	}

	/* The pill floats a little below the top edge, round at both ends when closed. */
	.ambient.pill {
		top: var(--pill-gap);
	}

	/* No curves. The gap above the pill still takes the pointer, so a throw to the top edge of the
	   screen opens Ambient as it does the notch. */
	.ambient.pill::before {
		top: auto;
		right: 0;
		bottom: 100%;
		left: 0;
		width: auto;
		height: var(--pill-gap);
		background: none;
	}

	.ambient.pill::after {
		display: none;
	}

	.pill .body {
		border-radius: var(--pill-closed-radius);
	}

	.pill.open .body {
		border-radius: var(--open-radius);
	}

	/* Liquid glass grows a little past its size and settles, and shrinks the same way. AmbientGlass
	   draws it, its curves and its shadow on a canvas below, and its corners follow the same
	   timing. */
	.ambient.glass {
		--widget-opacity: 40%;
		--morph: 0.38s cubic-bezier(0.32, 0, 0.24, 1.2);
	}

	.ambient.glass.open {
		--morph: 0.5s cubic-bezier(0.3, 1.45, 0.5, 1);
	}

	.ambient.glass::before,
	.ambient.glass::after,
	.glass .body {
		background: transparent;
	}

	/* The inward curves on the left and the right of the top edge. A circle at the far bottom
	   corner of each square cuts the curve out of the black, its edge blurred over 0.75px
	   centered on it, so the curve meets the top edge and the side of the body exactly. Each
	   square reaches 1px into the body, black on black, so no seam shows between them while
	   Ambient grows or shrinks. */
	.ambient::before,
	.ambient::after {
		position: absolute;
		top: 0;
		width: calc(var(--ear) + 1px);
		height: var(--ear);
		content: '';
	}

	.ambient::before {
		right: calc(100% - 1px);
		background: radial-gradient(
			circle at 0 100%,
			transparent calc(var(--ear) - 0.375px),
			black calc(var(--ear) + 0.375px)
		);
	}

	.ambient::after {
		left: calc(100% - 1px);
		background: radial-gradient(
			circle at 100% 100%,
			transparent calc(var(--ear) - 0.375px),
			black calc(var(--ear) + 0.375px)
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

	/* The closed widgets of two pages lie in one cell while they pass (see turnPage). */
	.closed {
		display: grid;
		grid-template: 100% / 100%;
		width: var(--closed-width);
		height: var(--closed-height);
		overflow: hidden;
	}

	.closed-page {
		grid-area: 1 / 1;
		min-width: 0;
		min-height: 0;
	}

	/* Once they faded out, the pages are hidden, so the web view does not draw them. */
	.opened {
		width: var(--open-width);
		height: var(--open-height);
		opacity: 0;
		visibility: hidden;
		transition:
			opacity 0.15s,
			visibility 0.15s;
	}

	.open .closed {
		opacity: 0;
	}

	.open .opened {
		opacity: 1;
		visibility: visible;
		transition:
			opacity 0.25s 0.1s,
			visibility 0.25s 0.1s;
	}
</style>
