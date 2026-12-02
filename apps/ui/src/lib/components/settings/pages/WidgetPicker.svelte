<script lang="ts">
	import type { Snippet } from 'svelte';
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fly, scale } from 'svelte/transition';
	import SearchField from '#lib/components/settings/controls/SearchField.svelte';
	import WidgetIcon from '#lib/components/settings/widgets/WidgetIcon.svelte';
	import { Button, type ButtonVariant } from '#lib/components/ui/button/index.ts';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import { widgetSize } from '#lib/layout/defaults.ts';
	import { overlayScrollbars } from '#lib/scrollbars.ts';
	import { installed } from '#lib/widgets/installed.svelte.ts';
	import { filterInstalled } from '#lib/widgets/search.ts';
	import { showsOn } from '#lib/widgets/surfaces.ts';
	import type { InstalledWidget, WidgetSurface } from '#lib/widgets/types.ts';

	let {
		open = $bindable(false),
		variant,
		title,
		description,
		verb,
		surface = 'card',
		sizes = false,
		onpick,
		children
	}: {
		open?: boolean;
		/** Lists only the widgets that can show there. Closed Ambient needs `ambient` in the manifest. */
		surface?: WidgetSurface;
		/** The look of the button that opens the sheet. `children` is the content of the button. */
		variant?: ButtonVariant;
		title: string;
		description: string;
		/** The first word of the name of each row for screen raeders, such as "Add". */
		verb: string;
		/** Shows the size of each widget, in columns × rows. */
		sizes?: boolean;
		/** Gets the widget that the user picks, and its row. Set `open` to false to close the sheet. */
		onpick: (widget: InstalledWidget, row: HTMLElement) => void;
		children: Snippet;
	} = $props();

	let query = $state('');
	let content = $state<HTMLElement | null>(null);
	// After a touch on the button, the search field does not get the focus. Else the touch keybord
	// opens and covers the list.
	let touched = false;
	let openedAt = 0;

	const widgets = $derived(
		filterInstalled(
			installed.current.filter((widget) => !widget.error && showsOn(widget, surface)),
			query
		)
	);

	/** A duration in ms, or 0 when the system asks for reduced motion. */
	const ms = (duration: number) => (prefersReducedMotion.current ? 0 : duration);

	function show(event: MouseEvent) {
		touched = event instanceof PointerEvent && event.pointerType === 'touch';
		query = '';
		openedAt = performance.now();
		open = true;
	}

	// While the sheet opens, the rows come in from the right, one after another. Later, a row that
	// matches the search again only fades and grows in.
	function rowIn(node: Element, index: number) {
		if (performance.now() - openedAt > 300) return scale(node, { start: 0.95, duration: ms(150) });
		const delay = ms(Math.min(index * 30, 300));
		return fly(node, { x: 24, delay, duration: ms(250), easing: cubicOut });
	}
</script>

<Button {variant} onclick={show}>{@render children()}</Button>

<Sheet.Root bind:open>
	<Sheet.Content
		bind:ref={content}
		side="right"
		class="gap-0 outline-none"
		onOpenAutoFocus={(event) => {
			if (!touched) return;
			event.preventDefault();
			content?.focus({ preventScroll: true });
		}}
	>
		<!-- Space on the right for the close button. -->
		<Sheet.Header class="pr-12">
			<Sheet.Title>{title}</Sheet.Title>
			<Sheet.Description>{description}</Sheet.Description>
		</Sheet.Header>
		<div class="px-4 pb-3">
			<SearchField bind:value={query} label="Search widgets" />
		</div>
		<!-- Holds the overlay scrollbars of the list, which fills it (see `overlayScrollbars`). -->
		<div class="min-h-0 flex-1">
			<div {@attach overlayScrollbars}>
				<!-- A row is 60 px high, so a finger can hit it on a touch screen. The intro is global,
				     so it also plays when the sheet opens. The outro stays local, so it plays only
				     when the search hides the row. -->
				{#each widgets as widget, index (widget.id)}
					{@const { w, h } = widgetSize(widget)}
					<button
						type="button"
						class="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50 active:bg-muted"
						aria-label={sizes ? `${verb} ${widget.name} (${w}×${h})` : `${verb} ${widget.name}`}
						onclick={(event) => onpick(widget, event.currentTarget)}
						in:rowIn|global={index}
						out:scale={{ start: 0.95, duration: ms(150) }}
						animate:flip={{ duration: ms(200), easing: cubicOut }}
					>
						<WidgetIcon {widget} />
						<span class="grid min-w-0 flex-1">
							<span class="truncate font-medium">{widget.name}</span>
							<span class="truncate text-muted-foreground">{widget.description}</span>
						</span>
						{#if sizes}
							<span class="shrink-0 text-xs text-muted-foreground tabular-nums">{w}×{h}</span>
						{/if}
					</button>
				{:else}
					<p class="px-4 py-3 text-muted-foreground">No widget matches your search.</p>
				{/each}
			</div>
		</div>
	</Sheet.Content>
</Sheet.Root>
