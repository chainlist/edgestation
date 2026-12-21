<script lang="ts">
	import PageTurningSettings from '#lib/components/settings/PageTurningSettings.svelte';
	import PageList from '#lib/components/settings/pages/PageList.svelte';
	import { pageDirection, pageTransition } from '#lib/state/settings.svelte.ts';
</script>

<PageList
	title="副屏页面"
	description="在副屏上用双指左右滑动来翻页。每个页面都有自己的网格。"
/>

<!-- How the Edge turns its pages. The preview above turns the same way. -->
<div class="mt-8">
	<PageTurningSettings screen="副屏" direction={pageDirection} transition={pageTransition} />
</div>
