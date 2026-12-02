<script lang="ts" module>
	/** The curve of the next hours spans this part of the 0..100 height of its box, from the top. */
	const CURVE_TOP = 8;
	const CURVE_BOTTOM = 70;
	/** The bar height for a 100 % chance of rain, from the bottom. */
	const BARS = 28;
</script>

<script lang="ts">
	import Icon from './Icon.svelte';
	import { curve } from './curve.ts';
	import type { Forecast } from './forecast.ts';
	import { degrees } from './format.ts';
	import { condition } from './weather-codes.ts';

	let {
		forecast,
		show
	}: {
		forecast: Forecast;
		/** The `show` setting: `band`, `current` or `today`. */
		show: string;
	} = $props();

	const now = $derived(condition(forecast.current.code, forecast.current.day));
	const hours = $derived(forecast.hours);
	const last = $derived(hours.length - 1);
	const low = $derived(Math.min(...hours.map((hour) => hour.temperature)));
	const high = $derived(Math.max(...hours.map((hour) => hour.temperature)));
	// As on the card, the top and the bottom of the curve are a minimum of 6 degrees apart, so a
	// flat day looks flat.
	const line = $derived.by(() => {
		const pad = Math.max(0, 6 - (high - low)) / 2;
		const [top, bottom] = [high + pad, low - pad];
		return curve(
			hours.map(
				(hour) =>
					CURVE_TOP + ((top - hour.temperature) / (top - bottom)) * (CURVE_BOTTOM - CURVE_TOP)
			)
		);
	});
</script>

<!-- Closed Ambient: one line with the weather icon and the temperature now, then what the `show`
     setting picks, in short. The next 24 hours are a small curve over the chance of rain, with the
     high and the low. Today in detail has the city and the conditions, as the summary of the card.
     The temperature now has the city. -->
<div class="closed">
	<span class="icon"><Icon {...now} /></span>
	<span class="temperature">{degrees(forecast.current.temperature)}</span>
	{#if show === 'band'}
		<svg class="trend" viewBox="0 0 {last} 100" preserveAspectRatio="none" aria-hidden="true">
			{#each hours as hour, i (hour.time)}
				{#if hour.rain}
					<rect
						class="bar"
						x={i - 0.3}
						y={100 - (hour.rain * BARS) / 100}
						width="0.6"
						height={(hour.rain * BARS) / 100}
					/>
				{/if}
			{/each}
			<path class="line" d={line} />
		</svg>
		<span class="range">
			<span>{degrees(high)}</span>
			<span>{degrees(low)}</span>
		</span>
	{:else if show === 'today'}
		<span class="lines">
			<span class="place">{forecast.place}</span>
			<span class="note">{now.label}</span>
		</span>
	{:else}
		<span class="note">{forecast.place}</span>
	{/if}
</div>

<style>
	/* The height of closed Ambient sets the size of all parts, because it is much wider than it is
	   high. */
	.closed {
		display: flex;
		align-items: center;
		gap: 18cqh;
		height: 100%;
		padding: 0 30cqh;
	}

	.icon {
		flex: none;
		width: 58cqh;
		height: 58cqh;
		color: var(--primary);
	}

	.temperature {
		flex: none;
		font-size: 44cqh;
		font-weight: 600;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}

	.trend {
		flex: 1;
		min-width: 0;
		height: 64cqh;
		overflow: visible;
		color: var(--chart-1);
	}

	.line {
		fill: none;
		stroke: currentColor;
		stroke-width: 2px;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.bar {
		fill: var(--chart-2);
		opacity: 0.7;
	}

	.range {
		display: flex;
		flex: none;
		flex-direction: column;
		font-size: 26cqh;
		font-weight: 600;
		line-height: 1.15;
		font-variant-numeric: tabular-nums;
		color: var(--muted-foreground);
	}

	.lines {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		line-height: 1.2;
	}

	.place,
	.note {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.place {
		font-size: 30cqh;
		font-weight: 600;
	}

	.note {
		flex: 1;
		min-width: 0;
		font-size: 32cqh;
		color: var(--muted-foreground);
	}

	.lines .note {
		font-size: 28cqh;
	}
</style>
