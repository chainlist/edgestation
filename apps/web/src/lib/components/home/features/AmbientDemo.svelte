<!--
	A live copy of Ambient (apps/ui/src/routes/ambient/+page.svelte) at the top of a made-up main
	screen. Like the real one, it opens when the pointer rests on it or on a tap, and closes when the
	pointer leaves. Its sizes are those of `AMBIENT` (apps/ui/src/lib/layout/ambient.ts), in CSS
	pixels of the screen: `--px` is one of them. The open page is the first Ambient page of the app,
	the clock and the media. The liquid glass is only a likeness: the app bends what is behind it
	with a shader, the site blurs it with `backdrop-filter`.
-->
<script lang="ts">
	import Droplets from '@lucide/svelte/icons/droplets';
	import Pause from '@lucide/svelte/icons/pause';
	import RectangleHorizontal from '@lucide/svelte/icons/rectangle-horizontal';
	import SkipBack from '@lucide/svelte/icons/skip-back';
	import SkipForward from '@lucide/svelte/icons/skip-forward';

	type Shape = 'notch' | 'pill';
	type Material = 'plain' | 'glass';

	const SHAPES = [
		{ value: 'notch', label: 'Notch' },
		{ value: 'pill', label: 'Pill' }
	] as const;

	const MATERIALS = [
		{ value: 'plain', label: 'Plain', icon: RectangleHorizontal },
		{ value: 'glass', label: 'Liquid glass', icon: Droplets }
	] as const;

	/** The time in ms that the pointer rests on Ambient before it opens, as in the app. */
	const OPEN_DELAY = 150;
	/** The time in ms that the pointer stays away before Ambient closes. */
	const CLOSE_DELAY = 400;
	/** Touch has no hover. When a touch opened Ambient, it closes after this time in ms. */
	const TOUCH_CLOSE_DELAY = 5000;

	// The defaults of the app.
	let shape = $state<Shape>('notch');
	let material = $state<Material>('glass');
	let open = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	/** Opens or closes Ambient after `ms`, unless another event comes first. */
	function after(ms: number, value: boolean) {
		clearTimeout(timer);
		timer = setTimeout(() => (open = value), ms);
	}

	function enter(event: PointerEvent) {
		clearTimeout(timer);
		if (!open) after(event.pointerType === 'touch' ? 0 : OPEN_DELAY, true);
	}

	function leave(event: PointerEvent) {
		after(event.pointerType === 'touch' ? TOUCH_CLOSE_DELAY : CLOSE_DELAY, false);
	}

	function key(event: KeyboardEvent) {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			after(0, !open);
		} else if (event.key === 'Escape') {
			after(0, false);
		}
	}

	$effect(() => () => clearTimeout(timer));

	// The time of the visitor. The prerendered page shows a fixed one until the page starts.
	const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
	const day = new Intl.DateTimeFormat(undefined, {
		weekday: 'long',
		month: 'long',
		day: 'numeric'
	});
	let now = $state<Date>();
	$effect(() => {
		now = new Date();
		const tick = setInterval(() => (now = new Date()), 1000);
		return () => clearInterval(tick);
	});
</script>

<!-- The two shapes under the top edge of the screen, as in Settings > Ambient > Display. -->
{#snippet shapeIcon(shape: Shape)}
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

<!-- The top of a monitor, fading out below. -->
<div
	class="rounded-t-[0.8rem] bg-gradient-to-b from-zinc-700 to-zinc-900 [mask-image:linear-gradient(to_bottom,black_60%,transparent)] p-[2px] pb-0 sm:p-[3px] sm:pb-0"
>
	<div class="rounded-t-[0.7rem] bg-black p-1 pb-0 sm:p-1.5 sm:pb-0">
		<div class="screen">
			<div class="desktop">
				<div class="wallpaper" aria-hidden="true">
					<span class="disc violet"></span>
					<span class="disc teal"></span>
					<span class="disc blue"></span>
					<div class="window">
						<div class="title">
							<span>Notes</span>
							<i class="minimize"></i>
							<i class="maximize"></i>
							<i class="close"></i>
						</div>
						<div class="lines">
							<i style:width="70%"></i>
							<i style:width="88%"></i>
							<i style:width="64%"></i>
							<i style:width="80%"></i>
							<i style:width="45%"></i>
						</div>
					</div>
				</div>

				<div
					class={['ambient', shape, material, open && 'open']}
					role="button"
					tabindex="0"
					aria-label="Ambient"
					aria-expanded={open}
					onpointerenter={enter}
					onpointerleave={leave}
					onclick={() => !open && after(0, true)}
					onkeydown={key}
					onblur={() => after(0, false)}
				>
					<div class="body">
						<div class="closed" aria-hidden={open}>
							{now ? time.format(now) : '10:30'}
						</div>
						<div class="opened" aria-hidden={!open}>
							<div class="card clock">
								<span class="time">{now ? time.format(now) : '10:30'}</span>
								<span class="date">{now ? day.format(now) : 'Today'}</span>
							</div>
							<div class="card media">
								<span class="art"></span>
								<span class="track">
									<span class="song">Slow Orbit</span>
									<span class="artist">Field Notes</span>
									<span class="progress"><i></i></span>
									<span class="controls">
										<SkipBack />
										<Pause />
										<SkipForward />
									</span>
								</span>
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	</div>
</div>

<div class="mt-6 flex flex-wrap items-center justify-center gap-3">
	<div role="group" aria-label="Shape" class="inline-flex rounded-xl border bg-card/60 p-1">
		{#each SHAPES as s (s.value)}
			<button
				type="button"
				class="option"
				aria-pressed={shape === s.value}
				onclick={() => (shape = s.value)}
			>
				{@render shapeIcon(s.value)}{s.label}
			</button>
		{/each}
	</div>
	<div role="group" aria-label="Material" class="inline-flex rounded-xl border bg-card/60 p-1">
		{#each MATERIALS as m (m.value)}
			<button
				type="button"
				class="option"
				aria-pressed={material === m.value}
				onclick={() => (material = m.value)}
			>
				<m.icon />{m.label}
			</button>
		{/each}
	</div>
</div>
<p class="mt-3 text-center text-sm text-muted-foreground">
	Rest the pointer on Ambient to open it, or tap it.
</p>

<style>
	/* The screen shows about 1280 of its CSS pixels across, so Ambient is easy to see. A narrow
	   screen shows its middle only, 660 pixels, so Ambient keeps a size that reads. */
	.screen {
		container-type: inline-size;
		overflow: hidden;
		border-radius: 0.3rem 0.3rem 0 0;
	}

	.desktop {
		--px: max(100cqw / 1280, min(100cqw / 660, 0.6px));
		position: relative;
		height: calc(380 * var(--px));
	}

	/* A made-up wallpaper with sharp shapes and a window, so the glass has something to blur. */
	.wallpaper {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background:
			radial-gradient(70% 120% at 15% 0%, oklch(0.42 0.16 285 / 0.9), transparent 70%),
			radial-gradient(60% 120% at 90% 10%, oklch(0.45 0.13 220 / 0.8), transparent 70%),
			linear-gradient(oklch(0.26 0.07 270), oklch(0.2 0.05 265));
	}

	.disc {
		position: absolute;
		border-radius: 50%;
		translate: -50% -50%;
	}

	.violet {
		top: calc(40 * var(--px));
		left: calc(50% - 110 * var(--px));
		width: calc(300 * var(--px));
		height: calc(300 * var(--px));
		background: radial-gradient(circle at 35% 30%, oklch(0.78 0.15 330), oklch(0.5 0.22 295));
	}

	.teal {
		top: calc(10 * var(--px));
		left: calc(50% + 230 * var(--px));
		width: calc(240 * var(--px));
		height: calc(240 * var(--px));
		background: radial-gradient(circle at 40% 70%, oklch(0.85 0.12 190), oklch(0.55 0.13 220));
	}

	.blue {
		top: calc(300 * var(--px));
		left: calc(50% + 420 * var(--px));
		width: calc(420 * var(--px));
		height: calc(420 * var(--px));
		background: radial-gradient(circle at 30% 30%, oklch(0.7 0.16 255), oklch(0.4 0.18 265));
	}

	.window {
		position: absolute;
		top: calc(120 * var(--px));
		left: calc(50% - 540 * var(--px));
		width: calc(400 * var(--px));
		height: calc(320 * var(--px));
		border: 1px solid oklch(1 0 0 / 12%);
		border-radius: calc(10 * var(--px));
		background: oklch(0.24 0.02 270);
		box-shadow: 0 calc(20 * var(--px)) calc(50 * var(--px)) oklch(0 0 0 / 0.45);
	}

	.title {
		display: flex;
		align-items: center;
		gap: calc(22 * var(--px));
		height: calc(34 * var(--px));
		padding: 0 calc(14 * var(--px));
		border-bottom: 1px solid oklch(1 0 0 / 8%);
		font-size: calc(13 * var(--px));
		color: oklch(1 0 0 / 70%);
	}

	.title span {
		margin-right: auto;
	}

	/* The minimize, maximize and close buttons of the title bar. */
	.title i {
		position: relative;
		width: calc(10 * var(--px));
		height: calc(10 * var(--px));
	}

	.minimize {
		border-bottom: 1px solid currentColor;
		translate: 0 -40%;
	}

	.maximize {
		border: 1px solid currentColor;
		border-radius: 1px;
	}

	.close::before,
	.close::after {
		position: absolute;
		top: 50%;
		left: 0;
		width: 100%;
		border-top: 1px solid currentColor;
		content: '';
		rotate: 45deg;
	}

	.close::after {
		rotate: -45deg;
	}

	.lines {
		display: grid;
		gap: calc(14 * var(--px));
		padding: calc(22 * var(--px)) calc(18 * var(--px));
	}

	.lines i {
		height: calc(9 * var(--px));
		border-radius: calc(5 * var(--px));
		background: oklch(1 0 0 / 16%);
	}

	/* Ambient, as on the main screen: closed 200 x 38, open 576 x 170. */
	.ambient {
		position: absolute;
		top: 0;
		left: 50%;
		width: calc(200 * var(--px));
		height: calc(38 * var(--px));
		translate: -50% 0;
		color: white;
		cursor: default;
		user-select: none;
		outline: none;
		--ear: calc(12 * var(--px));
		/* The radius of the bottom corners of the notch. */
		--radius: calc(14 * var(--px));
		--fill: black;
		--tile: oklch(0.27 0.02 270 / 60%);
		--dim: oklch(1 0 0 / 60%);
		--morph: 0.3s cubic-bezier(0.4, 0, 0.2, 1);
		transition:
			width var(--morph),
			height var(--morph),
			top var(--morph);
	}

	.ambient.open {
		width: calc(576 * var(--px));
		height: calc(170 * var(--px));
		--radius: calc(24 * var(--px));
		--morph: 0.4s cubic-bezier(0.22, 1, 0.36, 1);
	}

	/* Liquid glass grows a little past its size and settles, and shrinks the same way. */
	.ambient.glass {
		--fill: oklch(0.16 0.02 270 / 45%);
		--tile: oklch(1 0 0 / 9%);
		--morph: 0.38s cubic-bezier(0.32, 0, 0.24, 1.2);
	}

	.ambient.glass.open {
		--morph: 0.5s cubic-bezier(0.3, 1.45, 0.5, 1);
	}

	.ambient::before {
		position: absolute;
		content: '';
	}

	/* The notch is one layer under the body: its fill, or its glass, with the inward curves that
	   join it to the top edge, so the curves blur with the body and leave no seam. A mask cuts the
	   shape out: beside the body, a square less a circle at its far bottom corner for each curve,
	   and the body as two rectangles and two round corners. Each part reaches 1px into the next,
	   so they leave no seam either. The corners follow those of the body as it opens. */
	.ambient.notch::before {
		inset: 0 calc(-1 * var(--ear));
		background: var(--fill);
		/* The edges of the circles blur over 0.75px centered on them, so the curves meet the
		   straight edges exactly. */
		--outside-ear: transparent calc(var(--ear) - 0.375px), black calc(var(--ear) + 0.375px);
		--inside-corner: black calc(100% - 0.375px), transparent calc(100% + 0.375px);
		mask-image:
			radial-gradient(circle at 0 100%, var(--outside-ear)),
			radial-gradient(circle at 100% 100%, var(--outside-ear)), linear-gradient(black, black),
			linear-gradient(black, black),
			radial-gradient(circle farthest-side at 100% 0, var(--inside-corner)),
			radial-gradient(circle farthest-side at 0 0, var(--inside-corner));
		mask-position:
			0 0,
			100% 0,
			50% 0,
			50% 100%,
			left var(--ear) bottom 0,
			right var(--ear) bottom 0;
		mask-size:
			calc(var(--ear) + 1px) var(--ear),
			calc(var(--ear) + 1px) var(--ear),
			calc(100% - 2 * var(--ear)) calc(100% - var(--radius) + 1px),
			calc(100% - 2 * var(--ear) - 2 * var(--radius) + 2px) var(--radius),
			var(--radius) var(--radius),
			var(--radius) var(--radius);
		mask-repeat: no-repeat;
		transition: mask-size var(--morph);
	}

	/* The pill floats a little below the top edge, with no curves. The gap above it still takes
	   the pointer, as in the app. */
	.ambient.pill {
		top: calc(8 * var(--px));
	}

	.ambient.pill::before {
		right: 0;
		bottom: 100%;
		left: 0;
		height: calc(8 * var(--px));
	}

	.body {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: 0 0 var(--radius) var(--radius);
		transition: border-radius var(--morph);
	}

	.pill .body {
		border-radius: calc(19 * var(--px));
		background: var(--fill);
	}

	.pill.open .body {
		border-radius: calc(24 * var(--px));
	}

	.glass.notch::before,
	.glass.pill .body {
		backdrop-filter: blur(calc(9 * var(--px))) saturate(1.7) brightness(0.9);
	}

	/* A light rim along the bottom of the glass, all around the pill, which also casts a shadow. */
	.glass .body {
		box-shadow: inset 0 -1px 0 oklch(1 0 0 / 30%);
	}

	.glass.pill .body {
		box-shadow:
			inset 0 0 0 1px oklch(1 0 0 / 16%),
			inset 0 1px 1px oklch(1 0 0 / 22%),
			0 calc(10 * var(--px)) calc(30 * var(--px)) oklch(0 0 0 / 35%);
	}

	.ambient:focus-visible .body {
		outline: 2px solid var(--ring);
		outline-offset: 2px;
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
		display: grid;
		place-items: center;
		width: calc(200 * var(--px));
		height: calc(38 * var(--px));
		font-size: calc(20 * var(--px));
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.opened {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: calc(12 * var(--px));
		width: calc(576 * var(--px));
		height: calc(170 * var(--px));
		padding: calc(12 * var(--px));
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

	.card {
		min-width: 0;
		border-radius: calc(16 * var(--px));
		background: var(--tile);
	}

	.clock {
		display: grid;
		place-content: center;
		text-align: center;
	}

	.clock .time {
		font-size: calc(34 * var(--px));
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		line-height: 1.1;
	}

	.clock .date,
	.artist {
		font-size: calc(13 * var(--px));
		color: var(--dim);
	}

	.media {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: calc(14 * var(--px));
		align-items: center;
		padding: calc(14 * var(--px));
	}

	.art {
		width: calc(118 * var(--px));
		height: calc(118 * var(--px));
		border-radius: calc(10 * var(--px));
		background:
			radial-gradient(circle at 70% 30%, oklch(0.85 0.14 80) 0 18%, transparent 19%),
			linear-gradient(160deg, oklch(0.68 0.19 25), oklch(0.45 0.2 320));
	}

	.track {
		display: grid;
		min-width: 0;
	}

	.song {
		overflow: hidden;
		font-size: calc(16 * var(--px));
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.progress {
		height: calc(4 * var(--px));
		margin-top: calc(12 * var(--px));
		overflow: hidden;
		border-radius: calc(2 * var(--px));
		background: oklch(1 0 0 / 20%);
	}

	.progress i {
		display: block;
		width: 100%;
		height: 100%;
		background: white;
		animation: play 200s linear infinite;
	}

	@keyframes play {
		from {
			translate: -65% 0;
		}
		to {
			translate: 0 0;
		}
	}

	.controls {
		display: flex;
		justify-content: center;
		gap: calc(22 * var(--px));
		margin-top: calc(12 * var(--px));
	}

	.controls :global(svg) {
		width: calc(20 * var(--px));
		height: calc(20 * var(--px));
		fill: currentColor;
	}

	/* A segment of the switches below the screen, as in Settings. */
	.option {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		height: 2.25rem;
		padding: 0 0.85rem;
		border-radius: 0.6rem;
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--muted-foreground);
		transition:
			background-color 0.15s,
			color 0.15s;
	}

	.option:hover {
		color: var(--foreground);
	}

	.option[aria-pressed='true'] {
		background: var(--muted);
		color: var(--foreground);
	}

	.option :global(svg) {
		width: 1rem;
		height: 1rem;
	}

	@media (prefers-reduced-motion: reduce) {
		.ambient,
		.ambient::before,
		.body,
		.closed,
		.opened {
			transition-duration: 0s !important;
			transition-delay: 0s !important;
		}

		.progress i {
			animation: none;
		}
	}
</style>
