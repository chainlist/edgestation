<script lang="ts">
	import AmbientDemo from './AmbientDemo.svelte';

	const points = [
		{
			title: 'Notch or pill',
			text: 'Hang it from the top edge of the screen, or float it a little below.'
		},
		{
			title: 'Plain or liquid glass',
			text: "Solid black, or glass that blurs and bends what's behind it, and turns light over a bright window."
		},
		{
			title: 'Out of the way',
			text: 'It hides and pauses its widgets while a game or a video is full screen. Turn it on in Settings, under Ambient.'
		}
	];
</script>

<section>
	<div class="max-w-2xl">
		<p class="flex items-center gap-2 text-sm font-semibold text-primary">
			Ambient
			<span
				class="rounded-full border px-2 py-0.5 text-[11px] leading-none font-semibold tracking-wide text-muted-foreground uppercase"
				>Windows</span
			>
		</p>
		<h2 class="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
			Your widgets on the main screen too
		</h2>
		<p class="mt-4 text-muted-foreground">
			Ambient sits at the top of your main screen. Closed, it shows one widget at a glance: the
			time, what's playing, the weather or how hard your PC is working. Rest the pointer on it and
			it opens on a page of widgets, laid out on a grid like the Edge. Give it more pages and closed
			Ambient can turn through them, one widget after another.
		</p>
	</div>
	<div class="mt-10">
		<AmbientDemo />
	</div>
	<div class="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-3">
		{#each points as { title, text } (title)}
			<div class="border-l-2 border-primary/60 pl-4">
				<h3 class="font-semibold">{title}</h3>
				<p class="mt-1.5 text-sm text-muted-foreground">{text}</p>
			</div>
		{/each}
	</div>
</section>
