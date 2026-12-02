<script lang="ts">
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import { resolve } from '$app/paths';
	import RedditIcon from '#lib/components/RedditIcon.svelte';
	import { SUBREDDIT, SUBREDDIT_URL, VERSION } from '#lib/site.ts';
</script>

<section class="relative overflow-hidden border-t">
	<div
		class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom,oklch(0.55_0.2_260/0.3),transparent_60%)]"
		aria-hidden="true"
	></div>
	<div class="relative mx-auto max-w-3xl px-4 py-24 text-center sm:px-6">
		<h2 class="text-3xl font-bold tracking-tight sm:text-4xl">
			Put the screen below your screen to work
		</h2>
		<p class="mt-4 text-muted-foreground">EdgeStation for Windows and Linux, version {VERSION}.</p>
		<div class="mt-8 flex flex-wrap items-center justify-center gap-3">
			<a
				href={resolve('/download')}
				class="inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground shadow-[0_8px_30px_-8px] shadow-primary/60 transition hover:brightness-110"
			>
				Download <ArrowRight class="size-4" />
			</a>
			<a
				href={SUBREDDIT_URL}
				class="inline-flex h-12 items-center gap-2 rounded-xl border bg-card/60 px-6 font-semibold transition hover:bg-muted"
			>
				<RedditIcon class="size-5" />Join {SUBREDDIT}
			</a>
		</div>
		<p class="mt-4 text-sm text-muted-foreground">
			Show your setup, share your widgets, ask for help and suggest what comes next.
		</p>
	</div>
</section>
