<script lang="ts">
	import PageTurningSettings from '#lib/components/settings/PageTurningSettings.svelte';
	import PageList from '#lib/components/settings/pages/PageList.svelte';
	import { pageDirection, pageTransition } from '#lib/state/settings.svelte.ts';
</script>

<PageList
	title="Edge pages"
	description="Swipe with two fingers between pages on the Edge. Each page has its own grid."
/>

<!-- How the Edge turns its pages. The preview above turns the same way. -->
<div class="mt-8">
	<PageTurningSettings screen="the Edge" direction={pageDirection} transition={pageTransition} />
</div>
