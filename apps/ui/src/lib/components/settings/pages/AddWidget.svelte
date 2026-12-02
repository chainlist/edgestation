<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import { tick } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { widgetSize } from '#lib/layout/defaults.ts';
	import { newPlacement } from '#lib/layout/pages.ts';
	import type { Page } from '#lib/layout/types.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import type { InstalledWidget } from '#lib/widgets/types.ts';
	import WidgetPicker from './WidgetPicker.svelte';

	let { page }: { page: Page } = $props();

	const { editWaiting } = getPageSet();

	/** The view transition name of the row that flies into its new tile. The styles below use it. */
	const FLY = 'added-widget';

	let open = $state(false);

	// The new widget waits, and `editWaiting` saves it at once if it fits. If not, it stays red on
	// the grid until the user moves or resizes it onto free cells.
	function add(widget: InstalledWidget, row: HTMLElement) {
		const item = newPlacement(page, widget.id, widgetSize(widget));
		const place = () => {
			editWaiting(page.id, (items) => [...items, item]);
			open = false;
		};
		if (prefersReducedMotion.current || !('startViewTransition' in document)) return place();

		// The row flies into the new tile while the sheet fades out. A name can be on one element
		// only, so the row gives its name to the tile.
		const tile = () =>
			document.querySelector<HTMLElement>(`[data-placement="${CSS.escape(item.id)}"]`);
		row.style.viewTransitionName = FLY;
		const transition = document.startViewTransition({
			update: async () => {
				row.style.viewTransitionName = '';
				place();
				await tick();
				tile()?.style.setProperty('view-transition-name', FLY);
			},
			types: ['add-widget']
		});
		void transition.finished.then(() => tile()?.style.removeProperty('view-transition-name'));
	}
</script>

<WidgetPicker
	bind:open
	title="Add a widget"
	description="Pick one to add it to {page.name}. The size is in columns × rows."
	verb="Add"
	sizes
	onpick={add}
>
	<Plus />Add widget
</WidgetPicker>

<style>
	/* During the flight, only the whole window and the flying row are captured. If the editor and
	   its previews kept their own names, they would cover the sheet while it fades out. */
	:global(:root:active-view-transition-type(add-widget)) {
		view-transition-name: root;
	}
	:global(:root:active-view-transition-type(add-widget) main),
	:global(:root:active-view-transition-type(add-widget) [data-page]),
	:global(:root:active-view-transition-type(add-widget) [data-page-closed]) {
		view-transition-name: none !important;
	}
	:global(::view-transition-group(added-widget)) {
		animation-duration: 250ms;
		animation-timing-function: cubic-bezier(0.2, 0, 0, 1);
	}
</style>
