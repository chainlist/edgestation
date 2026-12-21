<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import { browseSort } from '#lib/state/settings.svelte.ts';
	import { paginate, sortListing, type ListingSort } from '#lib/widgets/marketplace/listing.ts';
	import { loadListing, marketplace } from '#lib/widgets/marketplace/state.svelte.ts';
	import { filterListing } from '#lib/widgets/search.ts';
	import ChoiceSelect from '#lib/components/settings/controls/ChoiceSelect.svelte';
	import RefreshButton from '#lib/components/settings/controls/RefreshButton.svelte';
	import SearchField from '#lib/components/settings/controls/SearchField.svelte';
	import BrowseCard from './BrowseCard.svelte';
	import CardGrid from './CardGrid.svelte';

	const SORTS: { value: ListingSort; label: string }[] = [
		{ value: 'downloads', label: '下载最多' },
		{ value: 'released', label: '最近更新' },
		{ value: 'name', label: '名称' }
	];
	let query = $state('');
	const shown = $derived(
		sortListing(filterListing(marketplace.listing ?? [], query), browseSort.current)
	);

	/** Browse shows 20 widgets at a time. A new search or sort goes back to the first page. */
	const PAGE_SIZE = 20;
	let pageIndex = $state(0);
	const browsePage = $derived(paginate(shown, pageIndex, PAGE_SIZE));
	let browseTop = $state<HTMLElement>();

	function turnPage(by: number) {
		pageIndex = browsePage.index + by;
		// The buttons are below the list, so scroll the start of the new page into veiw.
		browseTop?.scrollIntoView({ block: 'nearest' });
	}

	// The list loads one time for each Settings window. Refresh shows the widgets listed since then.
	let refreshing = $state(false);
	async function refresh() {
		refreshing = true;
		await loadListing(true);
		refreshing = false;
	}
</script>

<div class="grid gap-3">
	<div class="flex flex-wrap gap-2" bind:this={browseTop}>
		<SearchField
			bind:value={query}
			oninput={() => (pageIndex = 0)}
			label="搜索小部件市场"
			class="min-w-56 flex-1"
		/>
		<ChoiceSelect
			choices={SORTS}
			value={browseSort.current}
			class="w-48"
			onchange={(value) => {
				browseSort.current = value as ListingSort;
				pageIndex = 0;
			}}
		/>
		<RefreshButton label="刷新列表" busy={refreshing} onclick={refresh} />
	</div>

	<!-- A failed refresh keeps the previous list. -->
	{#if marketplace.listing && marketplace.error}
		<p class="px-1 text-sm text-destructive">无法刷新列表。{marketplace.error}</p>
	{/if}

	{#if !marketplace.listing}
		<Card.Root class="items-center gap-3 px-6 py-10 text-center">
			{#if marketplace.error}
				<p class="text-destructive">{marketplace.error}</p>
				<Button variant="outline" size="sm" onclick={() => loadListing(true)}>重试</Button>
			{:else}
				<p class="flex items-center gap-2 text-muted-foreground">
					<LoaderCircle class="size-4 animate-spin" />正在查找小部件…</p>
			{/if}
		</Card.Root>
	{:else if shown.length}
		<CardGrid>
			{#each browsePage.items as listed (listed.id)}
				<BrowseCard {listed} />
			{/each}
		</CardGrid>
	{:else}
		<Card.Root class="px-6 py-10 text-center text-muted-foreground">
			{query.trim() ? '没有匹配的小部件。' : 'The marketplace has no widgets yet.'}
		</Card.Root>
	{/if}

	{#if browsePage.count > 1}
		<div class="flex items-center justify-between gap-2 px-1">
			<p class="text-sm text-muted-foreground tabular-nums">
				第 {browsePage.first}-{browsePage.last} 项，共 {shown.length} 项
			</p>
			<div class="flex gap-2">
				<Button
					variant="outline"
					size="sm"
					disabled={browsePage.index === 0}
					onclick={() => turnPage(-1)}
				>
					<ChevronLeft />上一页</Button>
				<Button
					variant="outline"
					size="sm"
					disabled={browsePage.index === browsePage.count - 1}
					onclick={() => turnPage(1)}
				>下一页<ChevronRight />
				</Button>
			</div>
		</div>
	{/if}
	<p class="px-1 text-sm text-muted-foreground">市场小部件由其作者制作。每个小部件只在首次上架时检查一次，之后每次发布不会重新检查，并且与内置小部件拥有相同的权限。</p>
</div>
