<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import { overlay } from '#lib/widgets/webview/motion.ts';

	let {
		count,
		active,
		name,
		compact = false,
		vertical,
		onselect,
		onstep,
		open = $bindable(false)
	}: {
		count: number;
		active: number;
		/** The name of the open page. */
		name: string;
		/** A smaller bar and page name, for the small screen of Ambient. */
		compact?: boolean;
		vertical: boolean;
		/** Turns to the page at this index. */
		onselect: (index: number) => void;
		/** Turns this many pages from the open page. After the last page comes the first. */
		onstep: (by: number) => void;
		/** True while a dot is pressed. Then the bar and the big page name show. */
		open?: boolean;
	} = $props();

	/** At rest, the distance between dots (one button) and the size of one dot. */
	const PITCH = 20;
	const DOT = 8;
	/**
	 * When pressed, the bar with its two arrows, large enough to see around a finger. `margin` is
	 * the distance from the bar to the screen edge. A swipe of `swipe` pixels from the point of
	 * the press turns one page: up or left to the previous page, down or right to the next page.
	 * Held there, it turns one more page each `REPEAT_MS`. Back near that point, the next swipe
	 * can turn a page.
	 */
	const BAR = { length: 240, thick: 88, margin: 16, swipe: 40, icon: 'size-11' };
	/** The small screen of Ambient takes a mouse, so its bar is much smaller. */
	const COMPACT_BAR = { length: 88, thick: 26, margin: 6, swipe: 24, icon: 'size-5' };
	const REPEAT_MS = 1000;
	const bar = $derived(compact ? COMPACT_BAR : BAR);
	/** When pressed, the bar moves this far from the dots, so it is clear of the screen edge. */
	const rise = $derived(bar.thick / 2 + bar.margin - PITCH / 2);
	/**
	 * Wheel travel over the dots for one page. One notch of an mouse wheel turns one page at
	 * most. The bar shows while the wheel turns, and closes this long after it stops.
	 */
	const WHEEL_PX = 50;
	const WHEEL_IDLE_MS = 600;
	/** After a page change, the page name shows this long, whatever changed the page. */
	const FLASH_MS = 900;
	/** After a turn, the arrow of its way shows bigger this long. */
	const PULSE_MS = 200;
	const spring =
		'transition-[transform,width,height,opacity] duration-150 ease-[cubic-bezier(0.34,1.4,0.64,1)]';
	/** All parts of the bar sit on the middle of the dots and spring to their places. */
	const morph = `pointer-events-none absolute top-1/2 left-1/2 ${spring}`;

	let frame: HTMLElement;
	/**
	 * The press: its pointer, its point, its dot, if it turned a page, if a swipe can turn a page
	 * now, and the distance of the pointer from its point.
	 */
	let press: {
		id: number;
		x: number;
		y: number;
		dot: number;
		turned: boolean;
		armed: boolean;
		dx: number;
		dy: number;
	} | null = null;
	const middle = $derived((count - 1) / 2);

	/** Centers an element on the middle of the dots, then moves it along and across the axis. */
	function shift(along: number, across = 0) {
		const [x, y] = vertical ? [across, along] : [along, across];
		return `translate(-50%, -50%) translate(${x}px, ${y}px)`;
	}

	/** The width and height of a box with this length along the axis and this depth across it. */
	function box(along: number, across: number) {
		return vertical ? { w: `${across}px`, h: `${along}px` } : { w: `${along}px`, h: `${across}px` };
	}

	const track = $derived(open ? box(bar.length, bar.thick) : box((count - 1) * PITCH + DOT, DOT));
	const Back = $derived(vertical ? ChevronUp : ChevronLeft);
	const Next = $derived(vertical ? ChevronDown : ChevronRight);

	/** The way of the last turn, -1 or 1, for `PULSE_MS`. Else 0. */
	let pulse = $state(0);
	let pulseTimer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(pulseTimer));

	function step(by: number) {
		pulse = by;
		clearTimeout(pulseTimer);
		pulseTimer = setTimeout(() => (pulse = 0), PULSE_MS);
		onstep(by);
	}

	function down(e: PointerEvent, dot: number) {
		if (press || !e.isPrimary || e.button !== 0) return;
		// The dots own this pointer. The carousel must not start a swipe from it.
		e.stopPropagation();
		frame.setPointerCapture(e.pointerId);
		press = {
			id: e.pointerId,
			x: e.clientX,
			y: e.clientY,
			dot,
			turned: false,
			armed: true,
			dx: 0,
			dy: 0
		};
		open = true;
	}

	/** Turns one more page each `REPEAT_MS` while the pointer stays away from its point. */
	let repeat: ReturnType<typeof setInterval> | undefined;
	$effect(() => () => clearInterval(repeat));

	/** The way of the pointer from the point of the press, -1 or 1. 0 if it is too near. */
	function way() {
		if (!press || Math.max(Math.abs(press.dx), Math.abs(press.dy)) < bar.swipe) return 0;
		// The larger axis decides.
		return Math.sign(Math.abs(press.dx) > Math.abs(press.dy) ? press.dx : press.dy);
	}

	/**
	 * A swipe from the point of the press turns one page, then one more each `REPEAT_MS` while
	 * the pointer stays there. Back near that point, the next swipe can turn a page, until the
	 * press ends.
	 */
	function move(e: PointerEvent) {
		if (e.pointerId !== press?.id) return;
		press.dx = e.clientX - press.x;
		press.dy = e.clientY - press.y;
		if (!press.armed) {
			if (Math.max(Math.abs(press.dx), Math.abs(press.dy)) >= bar.swipe / 2) return;
			press.armed = true;
			clearInterval(repeat);
			return;
		}
		const by = way();
		if (!by) return;
		press.armed = false;
		press.turned = true;
		step(by);
		repeat = setInterval(() => {
			const by = way();
			if (by) step(by);
		}, REPEAT_MS);
	}

	/** A press that did not turn a page is a tap on its dot. */
	function release(e: PointerEvent) {
		if (e.pointerId !== press?.id) return;
		if (!press.turned && e.type === 'pointerup' && press.dot !== active) onselect(press.dot);
		clearInterval(repeat);
		press = null;
		open = false;
	}

	/** Wheel travel that did not turn a page yet. It is negative for the previous page. */
	let wheeled = 0;
	let wheelIdle: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(wheelIdle));

	function wheel(e: WheelEvent) {
		if (press) return;
		// Use the larger axis. A sideways wheel is as good for a row of dots as a normal wheel.
		const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
		// A wheel that counts lines or pages turns one page for each event.
		const px = e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? delta : Math.sign(delta) * WHEEL_PX;
		if (Math.sign(px) !== Math.sign(wheeled)) wheeled = 0;
		wheeled += px;
		open = true;
		clearTimeout(wheelIdle);
		wheelIdle = setTimeout(() => {
			wheeled = 0;
			if (!press) open = false;
		}, WHEEL_IDLE_MS);
		if (Math.abs(wheeled) < WHEEL_PX) return;
		step(Math.sign(wheeled));
		wheeled = 0;
	}

	/** True for `FLASH_MS` after a page change. Not when the page first shows. */
	let flashing = $state(false);
	let first = true;
	$effect(() => {
		void active;
		if (first) {
			first = false;
			return;
		}
		flashing = true;
		const timer = setTimeout(() => (flashing = false), FLASH_MS);
		return () => clearTimeout(timer);
	});
	const label = $derived(open || flashing);
</script>

{#snippet arrow(Icon: typeof Back, way: number)}
	<Icon
		class={[
			bar.icon,
			'transition-[scale,opacity] duration-150',
			pulse === way ? 'scale-125' : 'opacity-70'
		]}
	/>
{/snippet}

<!-- While a dot is pressed, and a moment after each page change, the page name shows big in the
     middle of the screen. Native views leave a hole for it while it shows (see `overlay`). -->
<div class="pointer-events-none absolute inset-0 grid place-items-center">
	<div
		{@attach label && overlay}
		class={[
			spring,
			'max-w-[90%] truncate border bg-card/80 font-semibold shadow-lg backdrop-blur-md',
			compact ? 'rounded-xl px-4 py-1.5 text-lg' : 'rounded-2xl px-6 py-2.5 text-3xl'
		]}
		style:opacity={label ? 1 : 0}
		style:transform="scale({label ? 1 : 0.8})"
		aria-hidden="true"
	>
		{name}
	</div>
</div>

<nav
	data-page-swipe-ignore
	class={[
		'absolute flex justify-center',
		vertical ? 'inset-y-0 right-0 flex-col' : 'inset-x-0 bottom-0'
	]}
>
	<!-- A press follows the captured pointer here, and the wheel turns pages over the dots. The
	     buttons are the accesible controls. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		bind:this={frame}
		class={['relative flex touch-none', vertical && 'flex-col']}
		onpointermove={move}
		onpointerup={release}
		onpointercancel={release}
		onlostpointercapture={release}
		onwheel={wheel}
	>
		<!-- A press opens the bar. While it is pressed, swipes turn pages. A tap goes to the page of
		     the dot. The click is only for the keyboard. -->
		{#each { length: count }, i (i)}
			<button
				class="size-5"
				aria-label="第 {i + 1} 页"
				onpointerdown={(e) => down(e, i)}
				onclick={(e) => e.detail === 0 && onselect(i)}
			></button>
		{/each}
		<!-- Open, the dots give way to the bar and its arrows. -->
		{#each { length: count }, i (i)}
			<span
				class={[morph, 'rounded-full bg-muted-foreground/40']}
				style:width="{DOT}px"
				style:height="{DOT}px"
				style:opacity={open ? 0 : 1}
				style:transform={shift((i - middle) * PITCH)}
			></span>
		{/each}
		<div
			class={[morph, 'rounded-full bg-primary']}
			style:width="{DOT}px"
			style:height="{DOT}px"
			style:opacity={open ? 0 : 1}
			style:transform={shift((active - middle) * PITCH)}
		></div>
		<div
			class={[
				morph,
				'flex items-center justify-between overflow-hidden rounded-full border bg-card/80 text-foreground shadow-lg backdrop-blur-md',
				vertical ? 'flex-col py-1' : 'px-1'
			]}
			style:width={track.w}
			style:height={track.h}
			style:opacity={open ? 1 : 0}
			style:transform={shift(0, open ? -rise : 0)}
		>
			{@render arrow(Back, -1)}
			{@render arrow(Next, 1)}
		</div>
	</div>
</nav>
