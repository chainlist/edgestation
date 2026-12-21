<script lang="ts">
	import Store from '@lucide/svelte/icons/store';
	import EmptyState from '#lib/components/settings/EmptyState.svelte';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import BrowseWidgets from '#lib/components/settings/widgets/BrowseWidgets.svelte';
	import MarketplaceSwitch from '#lib/components/settings/widgets/MarketplaceSwitch.svelte';
	import * as Card from '#lib/components/ui/card/index.ts';
	import { marketplaceOn } from '#lib/state/settings.svelte.ts';
	import { loadListing } from '#lib/widgets/marketplace/state.svelte.ts';

	// Turning the marketplace on loads the list too (see `switchMarketplace`).
	if (marketplaceOn.current) void loadListing();
</script>

<PageHeader title="小部件市场" description="其他人制作并发布的小部件。" />

<div class="grid gap-6">
	<MarketplaceSwitch />
	{#if marketplaceOn.current}
		<BrowseWidgets />
	{:else}
		<Card.Root class="gap-0 py-0">
			<EmptyState
				icon={Store}
				title="小部件市场未开启"
				text="开启后即可浏览并安装其他人制作的小部件。"
			/>
		</Card.Root>
	{/if}
</div>
