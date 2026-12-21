<script lang="ts">
	import type { WidgetApi } from '@edgestation/sdk';

	let props: { api: WidgetApi } = $props();
	// `api` does not change. A changed setting mounts the widget again.
	// svelte-ignore state_referenced_locally
	const { api } = props;

	interface Picture {
		src: string;
		name: string;
	}

	/** The longest side kept when a picture is shrunk for the card. The Edge is 1920 wide at most. */
	const MAX_SIDE = 1920;
	/** The most pictures one card holds. Each is saved in the widget data of the app. */
	const MAX_PICTURES = 12;
	const WEBP_QUALITY = 0.88;

	let pictures = $state.raw<Picture[]>([]);
	let index = $state(0);
	let loaded = $state(false);
	let busy = $state(false);
	let dragging = $state(false);
	let notice = $state('');
	let picker = $state<HTMLInputElement>();
	let cancelNotice: (() => void) | undefined;

	const fit = $derived(api.settings.fit === 'contain' ? 'contain' : 'cover');
	const interval = $derived(Math.max(0, Number(api.settings.rotate) || 0) * 1000);
	const current = $derived(pictures.length ? pictures[index % pictures.length] : undefined);

	function tell(text: string) {
		notice = text;
		cancelNotice?.();
		cancelNotice = api.after(3600, () => (notice = ''));
	}

	function readDataUrl(file: Blob): Promise<string> {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result));
			reader.onerror = () => reject(reader.error ?? new Error('read failed'));
			reader.readAsDataURL(file);
		});
	}

	/** Shrinks a photo to the largest useful size and keeps it as a data URL in the card. */
	async function prepare(file: File): Promise<Picture> {
		// Keep small GIFs as they are, so they still move.
		if (file.type === 'image/gif' && file.size <= 2 * 1024 * 1024) {
			return { src: await readDataUrl(file), name: file.name };
		}
		const bitmap = await createImageBitmap(file);
		try {
			const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
			const width = Math.max(1, Math.round(bitmap.width * scale));
			const height = Math.max(1, Math.round(bitmap.height * scale));
			const canvas = document.createElement('canvas');
			canvas.width = width;
			canvas.height = height;
			const context = canvas.getContext('2d');
			if (!context) throw new Error('no canvas');
			context.imageSmoothingEnabled = true;
			context.imageSmoothingQuality = 'high';
			context.drawImage(bitmap, 0, 0, width, height);
			const webp = canvas.toDataURL('image/webp', WEBP_QUALITY);
			const src = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.9);
			return { src, name: file.name };
		} finally {
			bitmap.close();
		}
	}

	async function load() {
		try {
			const saved = await api.storage.instance.get<Picture[]>('pictures');
			if (Array.isArray(saved)) {
				pictures = saved.filter(
					(item): item is Picture =>
						!!item && typeof item.src === 'string' && item.src.startsWith('data:')
				);
			}
		} catch {
			pictures = [];
		}
		loaded = true;
	}
	api.loading(load());

	async function addFiles(files: Iterable<File>) {
		const list = Array.from(files).filter(
			(file) =>
				file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name)
		);
		if (!list.length || busy) return;
		const room = MAX_PICTURES - pictures.length;
		if (room <= 0) {
			tell(`最多放 ${MAX_PICTURES} 张图片，请先清空`);
			return;
		}
		busy = true;
		const added: Picture[] = [];
		let failed = 0;
		for (const file of list.slice(0, room)) {
			try {
				added.push(await prepare(file));
			} catch {
				failed++;
			}
		}
		let saved = true;
		if (added.length) {
			const next = [...pictures, ...added];
			pictures = next;
			try {
				await api.storage.instance.set('pictures', next);
			} catch {
				saved = false;
			}
		}
		busy = false;
		if (!saved) tell('图片已放进卡片，但保存失败，重启后可能丢失');
		else if (list.length > room) tell(`最多放 ${MAX_PICTURES} 张，已加入前 ${room} 张`);
		else if (failed) tell(`有 ${failed} 张图片读不出来（可能是 HEIC 等不支持的格式）`);
	}

	function choose() {
		if (busy) return;
		if (picker) {
			picker.value = '';
			picker.click();
		}
	}

	async function picked(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		if (input.files?.length) await addFiles(input.files);
		input.value = '';
	}

	function next() {
		if (busy || pictures.length < 2) return;
		index = (index + 1) % pictures.length;
	}

	async function clearAll() {
		if (busy || !pictures.length) return;
		pictures = [];
		index = 0;
		try {
			await api.storage.instance.set('pictures', []);
			tell('已清空，点按卡片可以重新选择图片');
		} catch {
			tell('清空失败，请重试');
		}
	}

	function dragover(event: DragEvent) {
		const data = event.dataTransfer;
		if (!data || !Array.from(data.types).includes('Files')) return;
		event.preventDefault();
		data.dropEffect = 'copy';
		dragging = true;
	}

	function dragleave(event: DragEvent) {
		const root = event.currentTarget as HTMLElement;
		const next = event.relatedTarget as Node | null;
		if (!next || !root.contains(next)) dragging = false;
	}

	async function drop(event: DragEvent) {
		event.preventDefault();
		dragging = false;
		const files = event.dataTransfer?.files;
		if (files?.length) await addFiles(files);
	}

	// Rotate the pictures while the page shows. `every` waits while the page is off screen.
	$effect(() => {
		if (!loaded || interval <= 0 || pictures.length < 2) return;
		return api.every(interval, () => {
			index = (index + 1) % pictures.length;
		});
	});
</script>

<!-- eslint-disable-next-line -->
<div
	class="view"
	class:busy
	role="group"
	aria-label="图片"
	ondragover={dragover}
	ondragleave={dragleave}
	ondrop={drop}
>
	<input
		bind:this={picker}
		class="picker"
		type="file"
		accept="image/*"
		multiple
		onchange={picked}
	/>

	{#if current}
		<button
			type="button"
			class="photo-button"
			aria-label={pictures.length > 1 ? '下一张图片' : current.name || '图片'}
			title={pictures.length > 1 ? '点按切换下一张' : current.name}
			onclick={next}
		>
			<img class="photo" src={current.src} alt={current.name} style="object-fit: {fit}" draggable="false" />
		</button>

		{#if pictures.length > 1}
			<span class="count" aria-hidden="true">{index + 1} / {pictures.length}</span>
		{/if}

		<div class="actions">
			<button type="button" class="action" aria-label="添加图片" title="添加图片" onclick={choose}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M5 12h14M12 5v14" />
				</svg>
			</button>
			<button
				type="button"
				class="action"
				aria-label="清空图片"
				title="清空图片"
				onclick={() => void clearAll()}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
				</svg>
			</button>
		</div>
	{:else if loaded}
		<button type="button" class="empty" aria-label="选择本地图片" onclick={choose}>
			<svg class="mark" viewBox="0 0 24 24" aria-hidden="true">
				<rect x="3" y="3" width="18" height="18" rx="2" />
				<circle cx="9" cy="9" r="2" />
				<path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
			</svg>
			<span class="title">点按选择图片</span>
			<span class="hint">可一次选多张，也可以把图片拖进来</span>
		</button>
	{/if}

	{#if dragging}
		<div class="overlay drop" aria-hidden="true"><span>松开鼠标添加图片</span></div>
	{:else if busy}
		<div class="overlay" role="status"><span>正在处理图片…</span></div>
	{/if}

	{#if notice}
		<p class="notice" role="status">{notice}</p>
	{/if}
</div>

<style>
	.view {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		-webkit-tap-highlight-color: transparent;
		user-select: none;
	}

	.picker {
		display: none;
	}

	.photo-button,
	.empty {
		display: block;
		width: 100%;
		height: 100%;
		margin: 0;
		padding: 0;
		border: none;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
		outline: none;
		-webkit-tap-highlight-color: transparent;
	}

	.photo-button:active .photo {
		transform: scale(0.995);
	}

	.photo {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform 0.15s;
		user-select: none;
		-webkit-user-drag: none;
	}

	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: min(2.4cqh, 1.8cqw);
		padding: 0 6cqw;
		color: var(--muted-foreground);
		text-align: center;
	}

	.mark {
		width: min(21cqh, 17cqw);
		height: auto;
		margin-bottom: min(1.5cqh, 1.2cqw);
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-linejoin: round;
		opacity: 0.75;
	}

	.title {
		font-size: min(7cqh, 5cqw);
		font-weight: 600;
		color: var(--card-foreground);
	}

	.hint {
		font-size: min(4.6cqh, 3.3cqw);
		line-height: 1.35;
		opacity: 0.75;
	}

	.count {
		position: absolute;
		left: clamp(8px, 1.4cqw, 12px);
		bottom: clamp(8px, 1.4cqw, 12px);
		padding: 2px 10px;
		border-radius: 999px;
		background: rgb(0 0 0 / 0.5);
		color: #fff;
		font-size: clamp(11px, 2.2cqw, 14px);
		font-variant-numeric: tabular-nums;
		line-height: 1.5;
		pointer-events: none;
		-webkit-backdrop-filter: blur(10px);
		backdrop-filter: blur(10px);
	}

	.actions {
		position: absolute;
		top: clamp(8px, 1.4cqw, 12px);
		right: clamp(8px, 1.4cqw, 12px);
		display: flex;
		gap: clamp(6px, 1cqw, 10px);
	}

	.action {
		display: grid;
		place-items: center;
		width: clamp(32px, 8cqw, 42px);
		height: clamp(32px, 8cqw, 42px);
		margin: 0;
		padding: 0;
		border: 1px solid rgb(255 255 255 / 0.3);
		border-radius: 999px;
		background: rgb(0 0 0 / 0.5);
		color: #fff;
		cursor: pointer;
		outline: none;
		transition:
			background 0.15s,
			transform 0.1s;
		-webkit-tap-highlight-color: transparent;
		-webkit-backdrop-filter: blur(10px);
		backdrop-filter: blur(10px);
	}

	.action:hover {
		background: rgb(0 0 0 / 0.7);
	}

	.action:active {
		transform: scale(0.92);
	}

	.action svg {
		width: 52%;
		height: 52%;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.overlay {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 0 8cqw;
		background: rgb(0 0 0 / 0.52);
		color: #fff;
		font-size: min(6.5cqh, 4.2cqw);
		font-weight: 600;
		text-align: center;
		pointer-events: none;
		-webkit-backdrop-filter: blur(6px);
		backdrop-filter: blur(6px);
	}

	.overlay.drop {
		background: rgb(0 0 0 / 0.5);
		box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.85);
	}

	.notice {
		position: absolute;
		left: 50%;
		bottom: clamp(8px, 1.8cqw, 14px);
		max-width: calc(100% - 16px);
		margin: 0;
		padding: 5px 12px;
		border-radius: 14px;
		background: rgb(0 0 0 / 0.68);
		color: #fff;
		font-size: clamp(11px, 2.4cqw, 14px);
		line-height: 1.35;
		text-align: center;
		transform: translateX(-50%);
		pointer-events: none;
		-webkit-backdrop-filter: blur(10px);
		backdrop-filter: blur(10px);
	}

	@container (max-width: 280px) {
		.hint {
			display: none;
		}
	}
</style>
