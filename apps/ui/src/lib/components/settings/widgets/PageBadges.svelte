<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import type { pagesShowing } from '#lib/state/page-sets.svelte.ts';

	let { usage, class: className }: { usage: ReturnType<typeof pagesShowing>; class?: string } =
		$props();
</script>

<!-- Links to the pages that show a widget, with the icon of their screen. It is `relative` to stay
     above a streched link. -->
{#if usage.length}
	<div class={['relative flex flex-wrap justify-end gap-1', className]}>
		{#each usage as { set, pages } (set.href)}
			{#each pages as page (page.id)}
				<Badge
					href="{set.href}/{page.id}"
					variant="secondary"
					class="max-w-full"
					title="On the {page.name} page of {set.name}"
				>
					<set.icon /><span class="truncate">{page.name}</span>
				</Badge>
			{/each}
		{/each}
	</div>
{/if}
