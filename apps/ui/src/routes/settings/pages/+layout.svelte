<script lang="ts">
	import { edgePageSet, setPageSet } from '#lib/state/page-sets.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	setPageSet(edgePageSet);
</script>

{@render children()}
