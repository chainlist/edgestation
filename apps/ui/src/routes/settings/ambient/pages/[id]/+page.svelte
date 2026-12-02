<script lang="ts">
	import PageEditor from '#lib/components/settings/pages/PageEditor.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<PageEditor id={params.id} />
