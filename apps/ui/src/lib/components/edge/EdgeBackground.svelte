<script lang="ts">
	import { type BackgroundFit, type BackgroundFrame, blurRadius } from '#lib/theme/background.ts';

	/**
	 * An image, or a muted looping video if `video` is set. `blur` is 0 (sharp) to 1. The media
	 * fills its closest positioned ancestor, which clips it. `natural` gets the size of the media
	 * when it loads.
	 */
	let {
		src,
		video = false,
		frame,
		blur,
		playing = true,
		natural = $bindable(),
		onerror
	}: {
		src: string;
		video?: boolean;
		frame: BackgroundFrame;
		blur: number;
		/** A video plays only while this is true. */
		playing?: boolean;
		natural?: { width: number; height: number };
		onerror?: () => void;
	} = $props();

	const OBJECT_FIT: Record<BackgroundFit, string> = {
		fill: 'cover',
		fit: 'contain',
		stretch: 'fill'
	};

	const radius = $derived(blurRadius(blur));
	// The zoom scales around the same point as `object-position`, so every part stays in reach.
	// It also scales the blur, so the blur is smaller by the same amount.
	const style = $derived.by(() => {
		const at = `${frame.x}% ${frame.y}%`;
		const parts = [
			`object-fit:${OBJECT_FIT[frame.fit]}`,
			`object-position:${at}`,
			`transform-origin:${at}`,
			`transform:scale(${frame.zoom})`
		];
		if (radius > 0) parts.push(`filter:blur(${radius / frame.zoom}cqmin)`);
		return parts.join(';');
	});

	let player = $state<HTMLVideoElement>();
	$effect(() => {
		if (!player) return;
		// A pause before the start rejects `play`. A file that can not play fires `error`.
		if (playing) player.play().catch(() => {});
		else player.pause();
	});
</script>

<!-- The media goes past the box by two blur radii, so the blurred edges never fade into the color
     below it. The radius is in cqmin (see background.ts). -->
<div class="pointer-events-none absolute" style:inset="{-2 * radius}cqmin" aria-hidden="true">
	{#if video}
		<!-- A new file gets a new element, wich starts as `playing` says. -->
		{#key src}
			<video
				bind:this={player}
				{src}
				muted
				loop
				playsinline
				disablepictureinpicture
				class="size-full"
				{style}
				onloadedmetadata={(e) =>
					(natural = { width: e.currentTarget.videoWidth, height: e.currentTarget.videoHeight })}
				{onerror}
			></video>
		{/key}
	{:else}
		<img
			{src}
			alt=""
			decoding="async"
			draggable="false"
			class="size-full"
			{style}
			onload={(e) => {
				const image = e.currentTarget as HTMLImageElement;
				natural = { width: image.naturalWidth, height: image.naturalHeight };
			}}
			{onerror}
		/>
	{/if}
</div>
