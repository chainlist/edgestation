<!--
	Introduces the community of EdgeStation on the Edge, once: its subreddit. On Windows, the card is
	the next step after the card that introduces Ambient, so it waits for that one. It shows on every
	system, and not once the user has answered it (`communityIntroduced`).
-->
<script lang="ts">
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import MessagesSquare from '@lucide/svelte/icons/messages-square';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { communityIntroduced } from '#lib/state/settings.svelte.ts';
	import { openLink } from '#lib/tauri/links.ts';
	import { overlay } from '#lib/widgets/webview/motion.ts';
	import { ambientIntroShows } from './AmbientIntro.svelte';
	import EdgeDialog from './EdgeDialog.svelte';

	/** Large buttons, for a finger on the Edge. */
	const BUTTON = 'h-14 rounded-2xl px-6 text-xl';

	const SUBREDDIT = 'r/EdgeStationApp';
	const SUBREDDIT_URL = 'https://www.reddit.com/r/EdgeStationApp/';

	let error = $state<string>();

	// The settings are read before the first render (see routes/+layout.ts), so the card does not
	// flash for a user who has met the community.
	const shows = $derived(!communityIntroduced.current && !ambientIntroShows());

	async function visit() {
		error = undefined;
		try {
			await openLink(SUBREDDIT_URL);
			communityIntroduced.current = true;
		} catch (e) {
			console.error(e);
			error = `Couldn't open ${SUBREDDIT}: ${e}`;
		}
	}
</script>

{#if shows}
	<!-- Web views draw above the page, so they leave a hole for the backdrop (see `overlay`). The
	     Edge page puts this card before the update prompt and the ban notice, so they cover it. -->
	<EdgeDialog
		backdropClass="fixed z-50 items-center"
		attach={overlay}
		role="dialog"
		aria-modal="true"
		aria-labelledby="community-intro-title"
		aria-describedby="community-intro-text"
		class="flex w-[min(44rem,100%)] flex-col gap-6 p-8"
	>
		<div class="flex items-start gap-5">
			<MessagesSquare class="size-12 shrink-0 text-primary" aria-hidden="true" />
			<div class="grid gap-2">
				<h2 id="community-intro-title" class="text-3xl font-semibold">Join the community</h2>
				<p id="community-intro-text" class="text-xl text-muted-foreground">
					EdgeStation has a subreddit: <strong class="text-foreground">{SUBREDDIT}</strong>. Show
					your setup, share your widgets, ask for help and suggest what comes next.
				</p>
				{#if error}
					<p class="text-xl text-destructive">{error}</p>
				{/if}
			</div>
		</div>
		<div class="flex justify-end gap-3">
			<Button variant="outline" class={BUTTON} onclick={() => (communityIntroduced.current = true)}>
				Not now
			</Button>
			<Button class={BUTTON} onclick={visit}>
				<ExternalLink class="size-6" />Visit {SUBREDDIT}
			</Button>
		</div>
	</EdgeDialog>
{/if}
