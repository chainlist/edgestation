<script lang="ts">
	import Download from '@lucide/svelte/icons/download';
	import FolderOpen from '@lucide/svelte/icons/folder-open';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Store from '@lucide/svelte/icons/store';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import { marketplaceOn } from '#lib/state/settings.svelte.ts';
	import { installed, openWidgetsFolder, rescanWidgets } from '#lib/widgets/installed.svelte.ts';
	import { listingStatus } from '#lib/widgets/marketplace/listing.ts';
	import { marketplace, updateWidgets } from '#lib/widgets/marketplace/state.svelte.ts';
	import { filterInstalled } from '#lib/widgets/search.ts';
	import type { InstalledWidget } from '#lib/widgets/types.ts';
	import RefreshButton from '#lib/components/settings/controls/RefreshButton.svelte';
	import SearchField from '#lib/components/settings/controls/SearchField.svelte';
	import SegmentedControl from '#lib/components/settings/controls/SegmentedControl.svelte';
	import EmptyState from '#lib/components/settings/EmptyState.svelte';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import CardGrid from './CardGrid.svelte';
	import Count from './Count.svelte';
	import InstalledCard from './InstalledCard.svelte';

	type Filter = 'all' | InstalledWidget['source'];

	const FILTERS: { value: Filter; label: string }[] = [
		{ value: 'all', label: '全部' },
		{ value: 'builtin', label: '内置' },
		{ value: 'marketplace', label: '小部件市场' },
		{ value: 'local', label: '本地' }
	];

	let { widgets }: { widgets: InstalledWidget[] } = $props();

	// While the marketplace is off, its widgets are not in the list.
	const filters = $derived(
		marketplaceOn.current ? FILTERS : FILTERS.filter(({ value }) => value !== 'marketplace')
	);

	let query = $state('');
	let filter = $state<Filter>('all');
	let scanning = $state(false);

	const matched = $derived(filterInstalled(widgets, query));
	const inFilter = (value: Filter) =>
		value === 'all' ? matched : matched.filter((widget) => widget.source === value);
	const shown = $derived(inFilter(filter));

	/** The ids of the marketplace widgets that have a newer release they can install. */
	const outdated = $derived(
		widgets
			.filter((widget) => {
				const listed = marketplace.listing?.find((l) => l.id === widget.id);
				return listed && listingStatus(listed, widgets, marketplace.appVersion).kind === 'update';
			})
			.map((widget) => widget.id)
	);
	let updating = $state(false);
	let updateError = $state<string>();

	async function updateAll() {
		updating = true;
		updateError = undefined;
		try {
			await updateWidgets(outdated);
		} catch (error) {
			updateError = `更新小部件失败。${error}`;
		} finally {
			updating = false;
		}
	}

	async function rescan() {
		scanning = true;
		try {
			await rescanWidgets();
		} finally {
			scanning = false;
		}
	}
</script>

<PageHeader title="已安装" description="所有可以放到副屏页面上的小部件。">
	{#snippet actions()}
		{#if outdated.length}
			<Button
				size="sm"
				disabled={updating || outdated.some((id) => marketplace.busy(id))}
				onclick={updateAll}
			>
				{#if updating}<LoaderCircle class="animate-spin" />{:else}<Download />{/if}全部更新<Count count={outdated.length} />
			</Button>
		{/if}
	{/snippet}
</PageHeader>

<div class="grid gap-3">
	{#if updateError}
		<p class="px-1 text-sm text-destructive">{updateError}</p>
	{/if}
	<!-- A failed scan keeps the previous list. -->
	{#if installed.error}
		<p class="px-1 text-sm text-destructive">无法读取小部件文件夹。{installed.error}</p>
	{/if}
	<div class="flex flex-wrap items-center justify-between gap-2">
		<SegmentedControl
			items={filters}
			selected={({ value }) => value === filter}
			onpick={({ value }) => (filter = value)}
			name="Source"
		>
			{#snippet label({ value, label })}
				{@const list = inFilter(value)}
				{label}
				<Count count={list.length} broken={list.filter((widget) => widget.error).length} />
			{/snippet}
		</SegmentedControl>
		<div class="flex min-w-56 flex-1 items-center gap-1">
			<SearchField bind:value={query} label="搜索已安装的小部件" class="flex-1" />
			<RefreshButton label="重新扫描小部件文件夹" busy={scanning} onclick={rescan} />
			<Button
				variant="ghost"
				size="icon"
				title="打开小部件文件夹"
				aria-label="打开小部件文件夹"
				onclick={openWidgetsFolder}
			>
				<FolderOpen />
			</Button>
		</div>
	</div>

	{#if shown.length}
		<CardGrid>
			{#each shown as widget (widget.id)}
				<InstalledCard {widget} />
			{/each}
		</CardGrid>
	{:else}
		<Card.Root class="gap-0 py-0">
			{#if query.trim()}
				<p class="px-4 py-3.5 text-muted-foreground">没有已安装的小部件匹配搜索。</p>
			{:else if filter === 'marketplace'}
				<EmptyState
					icon={Store}
					title="还没有从市场安装小部件"
					text="从市场安装的小部件会显示在这里，并在这里检查和安装更新。"
				>
					<Button variant="outline" size="sm" href="/settings/widgets/marketplace"
						><Store />浏览小部件</Button
					>
				</EmptyState>
			{:else if filter === 'local'}
				<EmptyState
					icon={FolderOpen}
					title="还没有自己的小部件"
					text="每个小部件是一个文件夹，里面包含 manifest.json 和 main.js。把它放进小部件文件夹后重新扫描即可。"
				>
					<Button variant="outline" size="sm" onclick={openWidgetsFolder}
						><FolderOpen />打开文件夹</Button
					>
				</EmptyState>
			{:else}
				<p class="px-4 py-3.5 text-muted-foreground">未找到小部件。</p>
			{/if}
		</Card.Root>
	{/if}
	{#if filter === 'local'}
		<p class="px-1 text-sm text-muted-foreground">如果文件夹与内置或市场小部件同名（例如<code class="font-mono"
				>clock</code
			>，则会替换它。</p>
	{/if}
</div>
