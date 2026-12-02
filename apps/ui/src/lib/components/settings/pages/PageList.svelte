<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash from '@lucide/svelte/icons/trash';
	import { goto } from '$app/navigation';
	import { flip } from 'svelte/animate';
	import { quintOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { turnPage } from '#lib/components/edge/turn-page.ts';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import { tabGlide } from '#lib/components/settings/tab-glide.svelte.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Tabs from '#lib/components/ui/tabs/index.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import ClosedPreview from './ClosedPreview.svelte';
	import GridPreview from './GridPreview.svelte';
	import PreviewItem from './PreviewItem.svelte';

	/** The tabs of the pages in the page set of the context, with a preview of the open page. */
	let { title, description }: { title: string; description: string } = $props();

	const set = getPageSet();
	const pages = $derived(set.pages.current);

	const addAndEdit = () => goto(`${set.href}/${set.addPage()}`);

	// The open tab is the page that the user selected last, or the first page.
	const shown = $derived(pages.find((p) => p.id === set.shown.id) ?? pages[0]);
	const index = $derived(pages.indexOf(shown));

	/** The space between two previews when they pass. */
	const TURN_GAP_PX = 24;

	/** The side of the open page: 1 if it is after the page that was open before, -1 if before. */
	let side = $state(1);

	/** Opens the tab of page `id`, and turns its screen to the page. */
	function open(id: string) {
		side = Math.sign(pages.findIndex((p) => p.id === id) - index) || 1;
		set.shown.id = id;
		set.show(id);
	}

	/** Deletes the page `id` and opens the tab that takes its place. */
	function remove(id: string) {
		const i = pages.findIndex((p) => p.id === id);
		set.removePage(id);
		// The next page takes its place. After the last page, the page before it takes its place.
		const left = set.pages.current;
		side = i < left.length ? 1 : -1;
		set.shown.id = left[Math.min(i, left.length - 1)]?.id;
	}

	/** Turns the preview to another page as its screen does (see its page settings). */
	const turn = (side: number) => ({
		side,
		direction: set.direction.current,
		transition: set.transition.current,
		gap: TURN_GAP_PX
	});

	const glide = tabGlide(() => shown?.id);
</script>

<PageHeader {title} {description} />

{#if shown}
	<Tabs.Root bind:value={() => shown.id, open}>
		<!-- One row with the tabs in screen order, then the actions of the open page. The tabs wrap
		     if they do not fit. -->
		<div class="flex flex-wrap items-center gap-2">
			<Tabs.List class="max-w-full flex-wrap justify-start">
				{#each pages as page (page.id)}
					<div
						class="relative flex min-w-0"
						animate:flip={{ duration: prefersReducedMotion.current ? 0 : 350, easing: quintOut }}
					>
						<!-- The look of the open tab, in its own element so that it can glide between tabs. -->
						{#if page.id === shown.id}
							<span
								{@attach glide}
								class="pointer-events-none absolute top-0 left-0 size-full rounded-md border border-transparent bg-background shadow-sm dark:border-input dark:bg-input/30"
							></span>
						{/if}
						<Tabs.Trigger
							value={page.id}
							title={page.name}
							class="relative max-w-48 min-w-0 data-[state=active]:bg-transparent data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-transparent"
						>
							<span class="truncate">{page.name}</span>
						</Tabs.Trigger>
					</div>
				{/each}
			</Tabs.List>
			<Button
				size="icon-sm"
				variant="ghost"
				aria-label="Add page"
				title="Add page"
				onclick={addAndEdit}
			>
				<Plus />
			</Button>
			<div class="ml-auto flex gap-1">
				<Button
					size="icon-sm"
					variant="ghost"
					aria-label="Move left"
					title="Move left"
					disabled={index === 0}
					onclick={() => set.movePage(shown.id, -1)}
				>
					<ChevronLeft />
				</Button>
				<Button
					size="icon-sm"
					variant="ghost"
					aria-label="Move right"
					title="Move right"
					disabled={index === pages.length - 1}
					onclick={() => set.movePage(shown.id, 1)}
				>
					<ChevronRight />
				</Button>
				<Button
					size="icon-sm"
					variant="ghost"
					aria-label="Edit"
					title="Edit"
					href="{set.href}/{shown.id}"
				>
					<Pencil />
				</Button>
				<Button
					size="icon-sm"
					variant="ghost"
					aria-label="Delete"
					title="Delete"
					disabled={pages.length === 1}
					onclick={() => remove(shown.id)}
				>
					<Trash />
				</Button>
			</div>
		</div>
		<Tabs.Content value={shown.id}>
			<!-- Pages pass each other in one cell, which clips them but not the focus ring of the
			     preview. The key is the page, so its widgets come and go with it. They only scale in
			     or out when they are added to or removed from the open page. -->
			<div class="grid overflow-clip [overflow-clip-margin:0.25rem]">
				{#key shown.id}
					<!-- The whole preview opens the editor too. Ambient shows closed above open, as
					     the pointer finds it. -->
					<a
						href="{set.href}/{shown.id}"
						aria-label="Edit {shown.name}"
						in:turnPage={turn(side)}
						out:turnPage={turn(-side)}
						class="col-start-1 row-start-1 grid gap-3 rounded-lg outline-none [&>[data-preview]]:transition-[border-color,box-shadow] hover:[&>[data-preview]]:border-ring focus-visible:[&>[data-preview]]:border-ring focus-visible:[&>[data-preview]]:ring-3 focus-visible:[&>[data-preview]]:ring-ring/50"
					>
						{#if set.closed}
							<ClosedPreview page={shown} label="Closed" />
						{/if}
						<GridPreview page={shown} label="Open">
							{#each shown.items as item (item.id)}
								<PreviewItem widget={item.widget} rect={item} />
							{/each}
						</GridPreview>
					</a>
				{/key}
			</div>
		</Tabs.Content>
	</Tabs.Root>
{/if}
