<script lang="ts" module>
	import Keyboard from '@lucide/svelte/icons/keyboard';
	import Monitor from '@lucide/svelte/icons/monitor';
	import Package from '@lucide/svelte/icons/package';
	import Palette from '@lucide/svelte/icons/palette';
	import Settings from '@lucide/svelte/icons/settings';
	import Store from '@lucide/svelte/icons/store';
	import Users from '@lucide/svelte/icons/users';
	import { WINDOWS } from '#lib/platform.ts';
	import { ambientPageSet, edgePageSet } from '#lib/state/page-sets.svelte.ts';

	/**
	 * One section. No href can be the start of another href, becuase a path matches a section by its
	 * href prefix (see `settingsTransition`).
	 */
	interface NavItem {
		href: string;
		label: string;
		icon: typeof Settings;
	}

	/**
	 * The sidebar groups. A setting goes where its effect shows: App holds what changes every
	 * window, such as the theme, and each screen holds what changes only that screen. The two
	 * screens have the same sections: Display (where and how the screen shows) and Pages (its
	 * pages, and how it turns them). Browser profiles are in Widgets because web view widgets use
	 * them.
	 */
	const GROUPS: { label: string; sections: NavItem[] }[] = [
		{
			label: '应用',
			sections: [
				{ href: '/settings/general', label: '通用', icon: Settings },
				{ href: '/settings/appearance', label: '外观', icon: Palette },
				{ href: '/settings/shortcuts', label: '快捷键', icon: Keyboard }
			]
		},
		{
			label: '副屏',
			sections: [
				{ href: '/settings/edge/display', label: '显示', icon: Monitor },
				{ href: edgePageSet.href, label: '页面', icon: edgePageSet.icon }
			]
		},
		// Only Windows clips the Ambient window, so the other systems do not offer it.
		...(WINDOWS
			? [
					{
						label: '氛围模式',
						sections: [
							{ href: '/settings/ambient/display', label: '显示', icon: Monitor },
							{ href: ambientPageSet.href, label: '页面', icon: ambientPageSet.icon }
						]
					}
				]
			: []),
		{
			label: '小部件',
			sections: [
				{ href: '/settings/widgets/marketplace', label: '小部件市场', icon: Store },
				{ href: '/settings/widgets/installed', label: '已安装', icon: Package },
				{ href: '/settings/profiles', label: '浏览器配置', icon: Users }
			]
		}
	];

	/** The settings sections, in sidebar order. */
	export const SECTIONS = GROUPS.flatMap((group) => group.sections);
</script>

<script lang="ts">
	import MessageSquareHeart from '@lucide/svelte/icons/message-square-heart';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { page } from '$app/state';
	import { FEEDBACK_URL, SUBREDDIT } from '#lib/community.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { overlayScrollbars } from '#lib/scrollbars.ts';
	import { reloadWidgetWindows } from '#lib/tauri/events.ts';
	import { openLink } from '#lib/tauri/links.ts';

	// Each starts as `null`, the fallback value of Button. A bind to `undefined` throws an error.
	const links: Record<string, HTMLElement | null> = $state(
		Object.fromEntries(SECTIONS.map(({ href }) => [href, null]))
	);
	const active = $derived(SECTIONS.find(({ href }) => page.url.pathname.startsWith(href)));
	const highlighted = $derived(active && links[active.href]);

	// In a short window the links scroll, so the current one can be out of view, for example when
	// the settings open on a section near the bottom.
	$effect(() => highlighted?.scrollIntoView({ block: 'nearest' }));
</script>

<nav class="flex w-52 shrink-0 flex-col gap-1 border-r bg-sidebar pb-3">
	<!-- The left part of the title bar (see TitleBar), as high as it, and a drag region too. -->
	<p
		data-tauri-drag-region
		class="mb-2 flex h-10 shrink-0 items-center px-5.5 text-sm font-semibold select-none"
	>
		EdgeStation
	</p>
	<!-- Holds the overlay scrollbars of the links, which fill it (see `overlayScrollbars`). In a
	     short window the links scroll, and the title and the footer stay. OverlayScrollbars resets
	     the padding of the viewport, so the padding goes on an inner wrapper. -->
	<div class="min-h-0 flex-1">
		<div {@attach overlayScrollbars}>
			<div class="px-3 pb-3">
				<div class="relative grid gap-6">
					{#if highlighted}
						<!-- The higlight of the current section, in the accent color of the theme. It
						     slides from link to link, also across groups. -->
						<span
							class="absolute inset-x-0 top-0 h-9 rounded-md bg-primary/15 transition-transform duration-150 ease-out motion-reduce:transition-none"
							style:translate="0 {highlighted.offsetTop}px"
						></span>
					{/if}
					{#each GROUPS as group (group.label)}
						<!-- The space between the groups and the small caps label set them apart from
						     their links. No group is positioned: the links keep the grid as their
						     offset parent, which the highlight relies on. -->
						<div class="grid gap-1">
							<p
								class="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
							>
								{group.label}
							</p>
							{#each group.sections as { href, label, icon: Icon } (href)}
								<!-- The hover is a lighter tint of the accent. The current section has
								     the highlight below it, so it gets no hover of its own. -->
								<Button
									bind:ref={links[href]}
									{href}
									variant="ghost"
									aria-current={href === active?.href ? 'page' : undefined}
									class={[
										'relative justify-start',
										href === active?.href
											? 'text-primary hover:bg-transparent hover:text-primary dark:hover:bg-transparent'
											: 'hover:bg-primary/10 dark:hover:bg-primary/10'
									]}
								>
									<Icon />{label}
								</Button>
							{/each}
						</div>
					{/each}
				</div>
			</div>
		</div>
	</div>
	<footer class="grid gap-1 px-3">
		<!-- Filled with the accent of the theme, so it stands out from the links and from the
		     highlight of the current section. It opens a new post on the subreddit, where users
		     also ask for help and suggest what comes next. -->
		<Button
			onclick={() => openLink(FEEDBACK_URL).catch(console.error)}
			title="在浏览器中打开 {SUBREDDIT} 的新帖页面"
			class="justify-start"
		>
			<MessageSquareHeart />发送反馈</Button>
		<Button
			variant="ghost"
			onclick={() => reloadWidgetWindows().catch(console.error)}
			class="justify-start hover:bg-primary/10 dark:hover:bg-primary/10"
		>
			<RotateCcw />重载副屏</Button>
	</footer>
</nav>
