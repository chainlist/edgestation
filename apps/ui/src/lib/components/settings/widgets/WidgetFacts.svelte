<script lang="ts">
	import BadgeCheck from '@lucide/svelte/icons/badge-check';
	import type { Fact } from './facts.ts';

	let { facts }: { facts: Fact[] } = $props();
</script>

{#each facts as fact (fact.text)}
	<span
		class={['inline-flex items-center gap-1', fact.mono && 'font-mono', fact.title && 'relative']}
		title={fact.title}
	>
		{#if fact.icon}
			<fact.icon class="size-3.5" />
		{/if}
		{fact.text}
		{#if fact.verified}
			<span class="relative text-primary" title="已验证">
				<BadgeCheck class="size-3.5" aria-label="已验证" />
			</span>
		{/if}
	</span>
{/each}
