<!--
	Introduces Ambient on the Edge, once. Ambient is off by default and shows on the main screen, so
	a user who updates would not come across it. The card shows only on Windows, where Ambient runs,
	and not once the user has met Ambient (`ambientIntroduced`). The card that introduces the
	community waits for this one (see CommunityIntro).
-->
<script module lang="ts">
	import { WINDOWS } from '#lib/platform.ts';
	import { ambientIntroduced, ambientOn } from '#lib/state/settings.svelte.ts';

	/** If true, the card shows. Reactive in a `$derived` or an effect. */
	export const ambientIntroShows = () =>
		WINDOWS && !ambientIntroduced.current && !ambientOn.current;
</script>

<script lang="ts">
	import AmbientScreen from '#lib/components/settings/pages/AmbientScreen.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { switchAmbient } from '#lib/tauri/ambient.ts';
	import { openSettings } from '#lib/tauri/settings-window.ts';
	import { overlay } from '#lib/widgets/webview/motion.ts';
	import EdgeDialog from './EdgeDialog.svelte';

	/** Large buttons, for a finger on the Edge. */
	const BUTTON = 'h-14 rounded-2xl px-6 text-xl';

	/** The two shapes of Ambient, side by side, whatever shape the user picked. */
	const SHAPES = [
		{ shape: 'notch', label: '刘海' },
		{ shape: 'pill', label: '胶囊' }
	] as const;

	let busy = $state(false);
	let error = $state<string>();

	// Ambient turned on, here or in Settings, counts as met. Without this, a user who turns it on in
	// Settings and off again later would get the card then.
	$effect(() => {
		if (ambientOn.current && !ambientIntroduced.current) ambientIntroduced.current = true;
	});

	// The settings are read before the first render (see routes/+layout.ts), so the card does not
	// flash for a user who has met Ambient.
	const shows = $derived(ambientIntroShows());

	// The copy of closed Ambient shows the time, as the first Ambient page does by default.
	const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
	let now = $state(new Date());
	$effect(() => {
		if (!shows) return;
		const timer = setInterval(() => (now = new Date()), 1000);
		return () => clearInterval(timer);
	});

	async function turnOn() {
		busy = true;
		error = undefined;
		try {
			await switchAmbient(true);
			ambientIntroduced.current = true;
			// Ambient is on, so the card closes. Settings opens where the user changes its shape and
			// material, next to its pages.
			openSettings('/settings/ambient/display').catch(console.error);
		} catch (e) {
			console.error(e);
			error = `开启氛围模式失败：${e}`;
		} finally {
			busy = false;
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
		aria-labelledby="ambient-intro-title"
		aria-describedby="ambient-intro-text"
		class="flex w-[min(56rem,100%)] flex-col gap-6 p-8"
	>
		<div class="grid grid-cols-2 gap-4" aria-hidden="true">
			{#each SHAPES as { shape, label } (shape)}
				<!-- The pill floats below the top edge, so its copy is taller. The first row stretches
				     the notch copy to the same height, and the captions line up. -->
				<figure class="grid grid-rows-[1fr_auto] gap-2">
					<AmbientScreen open={false} {shape}>
						<!-- `--px` is one CSS pixel of the real screen (see AmbientScreen). -->
						<div
							class="grid size-full place-items-center font-semibold tabular-nums"
							style:font-size="calc(20 * var(--px))"
						>
							{clock.format(now)}
						</div>
					</AmbientScreen>
					<figcaption class="text-center text-lg text-muted-foreground">{label}</figcaption>
				</figure>
			{/each}
		</div>
		<div class="grid gap-2">
			<h2 id="ambient-intro-title" class="text-3xl font-semibold">认识氛围模式</h2>
			<p id="ambient-intro-text" class="text-xl text-muted-foreground">在主屏顶部显示一个刘海或胶囊。收起时会显示任意兼容的小部件，例如时间或天气。将鼠标停在上面即可展开：和副屏一样，每一页都是放置小部件的网格。可在「设置 → 氛围模式」中配置。</p>
			{#if error}
				<p class="text-xl text-destructive">{error}</p>
			{/if}
		</div>
		<div class="flex justify-end gap-3">
			<Button
				variant="outline"
				class={BUTTON}
				disabled={busy}
				onclick={() => (ambientIntroduced.current = true)}
			>暂不</Button>
			<Button class={BUTTON} disabled={busy} onclick={turnOn}>开启氛围模式</Button>
		</div>
	</EdgeDialog>
{/if}
