<script lang="ts">
	import { ambientPageSet, setPageSet } from '#lib/state/page-sets.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	setPageSet(ambientPageSet);
</script>

{@render children()}
