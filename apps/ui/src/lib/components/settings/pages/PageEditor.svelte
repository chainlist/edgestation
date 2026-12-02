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
			<h2 class="text-sm font-medium">Open</h2>
		{/if}
		<GridEditor {page} selected={editing?.id} onselect={toggle} ondragstart={close} />
		<p class="text-xs text-muted-foreground">
			Changes show on {set.name} right away. Click a widget to change its settings, when it has some.
			Drag it to move it, drag any of its corners to resize it. Hover it to remove it. A red widget does
			not fit yet. It is not saved and does not show on {set.name} until you move or resize it onto free
			cells.
		</p>
		<WidgetSettings {page} item={editing} onclose={close} />
	</div>
{:else}
	<PageHeader title="Page not found">
		{#snippet actions()}
			<Button variant="outline" href={set.href}><ArrowLeft />All pages</Button>
		{/snippet}
	</PageHeader>
{/if}
