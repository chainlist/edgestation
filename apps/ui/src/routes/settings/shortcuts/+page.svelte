<script lang="ts">
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import ShortcutRow from '#lib/components/settings/ShortcutRow.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import {
		ACTIONS,
		changeShortcut,
		resolveShortcuts,
		SHORTCUT_ACTIONS,
		usedBy,
		type ShortcutAction
	} from '#lib/shortcuts/actions.ts';
	import { shortcuts, shortcutsFailed } from '#lib/state/settings.svelte.ts';

	/** The actions by group, in catalogue order. */
	const GROUPS = [...new Set(ACTIONS.map((action) => SHORTCUT_ACTIONS[action].group))].map(
		(group) => ({ group, actions: ACTIONS.filter((a) => SHORTCUT_ACTIONS[a].group === group) })
	);

	/** Notes that show below the shortcuts of a group. */
	const NOTES: Record<string, string> = {
		Pages:
			'在最后一页按“下一页”会回到第一页。在副屏上滚动页码圆点也可以翻页。'
	};

	const current = $derived(resolveShortcuts(shortcuts.current));
	const changed = $derived(Object.keys(shortcuts.current).length > 0);

	function taken(action: ShortcutAction, shortcut: string) {
		const other = usedBy(current, shortcut, action);
		return other ? `「${SHORTCUT_ACTIONS[other].label}」已经使用了这组按键。` : null;
	}
</script>

<PageHeader
	title="快捷键"
	description="全局快捷键在任何应用里都生效，不用伸手去碰副屏也能操作。点击某个快捷键，然后按下你想要的新按键。"
>
	{#snippet actions()}
		<Button variant="outline" disabled={!changed} onclick={() => (shortcuts.current = {})}>
			<RotateCcw />恢复默认</Button>
	{/snippet}
</PageHeader>

<div class="grid gap-8">
	{#each GROUPS as { group, actions } (group)}
		{#snippet groupNote()}{NOTES[group]}{/snippet}
		<SettingsGroup title={group} note={NOTES[group] ? groupNote : undefined}>
			{#each actions as action (action)}
				{@const { label, description } = SHORTCUT_ACTIONS[action]}
				<ShortcutRow
					{label}
					{description}
					value={current[action]}
					fallback={SHORTCUT_ACTIONS[action].default}
					onchange={(value) =>
						(shortcuts.current = changeShortcut(shortcuts.current, action, value))}
					failed={shortcutsFailed.current.includes(action)}
					check={(shortcut) => taken(action, shortcut)}
				/>
			{/each}
		</SettingsGroup>
	{/each}
</div>
