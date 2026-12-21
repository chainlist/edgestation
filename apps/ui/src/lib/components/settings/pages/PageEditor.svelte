<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import { page as route } from '$app/state';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { placementsOf } from '#lib/layout/pages.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import { installed } from '#lib/widgets/installed.svelte.ts';
	import { hasSettings } from '#lib/widgets/settings.ts';
	import AddWidget from './AddWidget.svelte';
	import ClosedWidget from './ClosedWidget.svelte';
	import GridEditor from './GridEditor.svelte';
	import PageForm from './PageForm.svelte';
	import WidgetSettings, { commitSettings } from './WidgetSettings.svelte';

	/** The editor of page `id` in the page set of the context. */
	let { id }: { id: string } = $props();

	const set = getPageSet();
	const page = $derived(set.pages.current.find((p) => p.id === id));

	// Back on the page list, the tab of this page is open, and its grid shrinks back into it.
	$effect.pre(() => {
		set.shown.id = id;
	});

	// `?widget=<placement id>` opens the settings of that widget, for example from the Browser
	// profiles page.
	let selectedId = $state(route.url.searchParams.get('widget') ?? undefined);
	// The widget whose settings are open, on the grid or closed. It is undefined if the widget has
	// no settings or is remved, or if another page opens.
	const editing = $derived.by(() => {
		const item = page && placementsOf(page).find((item) => item.id === selectedId);
		const widget = item && installed.current.find((w) => w.id === item.widget);
		return hasSettings(widget, item?.settings) ? item : undefined;
	});

	/** A click on a widget opens its settings, or closes them if they are already open. */
	function toggle(id: string) {
		commitSettings();
		selectedId = editing?.id === id ? undefined : id;
	}

	function close() {
		commitSettings();
		selectedId = undefined;
	}
</script>

{#if page}
	<PageHeader title={page.name} back={set.href}>
		{#snippet heading()}<PageForm {page} />{/snippet}
		{#snippet actions()}<AddWidget {page} />{/snippet}
	</PageHeader>
	<!-- Ambient shows closed above open, as on the page list and on the screen. -->
	{#if set.closed}
		<div class="mb-8"><ClosedWidget {page} selected={editing?.id} onsettings={toggle} /></div>
	{/if}
	<div class="grid gap-3">
		{#if set.closed}
			<h2 class="text-sm font-medium">展开</h2>
		{/if}
		<GridEditor {page} selected={editing?.id} onselect={toggle} ondragstart={close} />
		<p class="text-xs text-muted-foreground">更改会立即显示在{set.name} 上。点击小部件可修改它的设置（如果有）。拖动它可移动，拖动任意角可调整大小。悬停可移除。红色小部件表示暂时放不下，不会被保存，也不会显示在{set.name}，直到你把它移动或缩放到空白格子。</p>
		<WidgetSettings {page} item={editing} onclose={close} />
	</div>
{:else}
	<PageHeader title="找不到页面">
		{#snippet actions()}
			<Button variant="outline" href={set.href}><ArrowLeft />所有页面</Button>
		{/snippet}
	</PageHeader>
{/if}
