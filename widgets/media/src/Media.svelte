<script lang="ts">
	import type { MediaAction, MediaInfo, WidgetApi } from '@edgestation/sdk';
	import Controls from './Controls.svelte';
	import Cover from './Cover.svelte';
	import Progress from './Progress.svelte';
	import { fetchLyrics, type LyricLine } from './lyrics.ts';

	let props: { api: WidgetApi } = $props();
	// `api` does not change. A changed setting mounts the widget again.
	// svelte-ignore state_referenced_locally
	const { api } = props;
	const ambient = api.surface === 'ambient';
	// The lyrics font size, from the placement settings. 1 is the size the card is designed with.
	const LYRIC_SCALES: Record<string, number> = { sm: 0.75, md: 1, lg: 1.3, xl: 1.6, xxl: 2 };
	const lyricScale = $derived(LYRIC_SCALES[api.settings.lyricSize] ?? 1);

	/** All sessions. `undefined` until the first read. */
	let sessions = $state.raw<MediaInfo[]>();
	/**
	 * The session that the user stepped to. While it is set, the widget shows it, not the current
	 * session. It clears when the session becomes current or closes.
	 */
	let chosen = $state<string | null>(null);
	/** The shown session. `undefined` until the first read, `null` if nothing plays. */
	const now = $derived(
		sessions &&
			(sessions.find((session) => session.id === chosen) ??
				sessions.find((session) => session.current) ??
				sessions[0] ??
				null)
	);
	const playing = $derived(!!now?.playing);
	const title = $derived(now ? now.title || '未知标题' : '未在播放');
	const index = $derived(sessions && now ? sessions.indexOf(now) : 0);
	let art = $state.raw<string | null>(null);
	let shownArt: number | null = null;

	// The art is large, so get it only when it changes.
	async function loadArt() {
		const shown = now;
		const artId = shown?.art ?? null;
		if (artId === shownArt) return;
		shownArt = artId;
		const url = shown && artId != null ? await api.media.art(shown.id) : null;
		// A step to an other session during the wait can have loaded newer art.
		if (shownArt === artId) art = url;
	}

	/** The time of the last read and the time now, in ms. The track plays on between reads. */
	let readAt = $state(0);
	let tick = $state(0);
	const position = $derived.by(() => {
		if (now?.position == null) return 0;
		const played = now.playing ? ((tick - readAt) / 1000) * now.rate : 0;
		return Math.min(now.position + played, now.duration ?? Infinity);
	});

	const refresh = api.guard(async () => {
		const read = await api.media.sessions();
		const kept = read.find((session) => session.id === chosen);
		if (!kept || kept.current) chosen = null;
		sessions = read;
		readAt = tick = performance.now();
		await loadArt();
	});
	// The host tells when something changes. The position moves on with no event, so a timer
	// moves it here, and it asks the host nothing. Four ticks a second keep the lyrics line in time.
	api.media.onChange(refresh);
	api.every(250, () => (tick = performance.now()));
	refresh();

	const step = api.guard(async () => {
		if (!sessions?.length) return;
		const next = sessions[(index + 1) % sessions.length];
		chosen = next.current ? null : next.id;
		await loadArt();
	});

	// Apps need a short time to aply a command. Look again soon, so the button shows it.
	let cancelSoon: (() => void) | undefined;
	const send = api.guard(async (action: MediaAction | 'restart') => {
		if (!now) return;
		if (action === 'restart') await api.media.seek(0, now.id);
		else await api.media.control(action, now.id);
		cancelSoon?.();
		cancelSoon = api.after(300, refresh);
	});

	// ---------- Lyrics (LRCLIB, looked up when the card is turned to lyrics) ----------
	type LyricsState = 'idle' | 'loading' | 'ready' | 'none' | 'error';
	let showLyrics = $state(false);
	let lyricsState = $state<LyricsState>('idle');
	let lyricLines = $state.raw<LyricLine[]>([]);
	let lyricPlain = $state('');
	let lyricInstrumental = $state(false);
	/** The track the loaded lyrics belong to. `''` when they must be asked for again. */
	let lyricsKey = $state('');
	let lyricsRequest = 0;
	let lyricsList = $state<HTMLElement>();

	/** Identifies the track for the lyrics: a new session, title, artist, album or duration. */
	const trackKey = $derived(
		now ? [now.id, now.title, now.artist, now.album, now.duration ?? ''].join('\u0000') : ''
	);

	$effect(() => {
		if (!now) {
			showLyrics = false;
			return;
		}
		const key = trackKey;
		if (!showLyrics || ambient || key === lyricsKey) return;
		lyricsKey = key;
		const request = ++lyricsRequest;
		const info = now;
		lyricsState = 'loading';
		lyricLines = [];
		lyricPlain = '';
		lyricInstrumental = false;
		void (async () => {
			try {
				const result = await fetchLyrics(api, info);
				if (request !== lyricsRequest) return;
				if (!result) {
					lyricsState = 'none';
					return;
				}
				lyricLines = result.timed;
				lyricPlain = result.plain;
				lyricInstrumental = result.instrumental;
				lyricsState = 'ready';
			} catch {
				if (request === lyricsRequest) {
					lyricsState = 'error';
					lyricsKey = '';
				}
			}
		})();
	});

	/** The index of the line that is sung at the current position, or -1 without a timeline. */
	const activeLine = $derived.by(() => {
		if (!lyricLines.length || now?.position == null) return -1;
		const at = position + 0.15;
		let lo = 0;
		let hi = lyricLines.length - 1;
		let found = -1;
		while (lo <= hi) {
			const mid = (lo + hi) >> 1;
			if (lyricLines[mid].time <= at) {
				found = mid;
				lo = mid + 1;
			} else {
				hi = mid - 1;
			}
		}
		return found;
	});

	// Keep the current line in the middle of the lyrics as the track plays.
	$effect(() => {
		if (!showLyrics || !lyricsList || activeLine < 0) return;
		const line = lyricsList.querySelector<HTMLElement>(`[data-line="${activeLine}"]`);
		if (!line) return;
		const top = line.offsetTop - lyricsList.clientHeight / 2 + line.offsetHeight / 2;
		lyricsList.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
	});

	function openLyrics() {
		if (!now || ambient) return;
		showLyrics = true;
	}

	function closeLyrics() {
		showLyrics = false;
	}

	function lyricsKeydown(event: KeyboardEvent) {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			closeLyrics();
		}
	}

	function openKeydown(event: KeyboardEvent) {
		if (event.target !== event.currentTarget) return;
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			openLyrics();
		}
	}
</script>

<!-- `el` is the size container, so its padding cannot use cqh or cqw. Put the layout in it. -->
{#if now !== undefined}
	{#if ambient}
		<!-- One line: the art and the title. Closed Ambient gets no clicks, because the pointer
		     opens it, so it has no buttons. -->
		<div class="ambient" class:idle={!now}>
			<Cover {art} />
			<p class="line">{title}</p>
		</div>
	{:else if showLyrics}
		<!-- The lyrics fill the card. A tap anywhere goes back to the art and the controls. -->
		<div
			class="lyrics"
			style="--lyric-scale: {lyricScale}"
			role="button"
			tabindex="0"
			aria-label="返回封面"
			onclick={closeLyrics}
			onkeydown={lyricsKeydown}
		>
			{#if lyricsState === 'ready' && lyricLines.length}
				<div class="scroll" bind:this={lyricsList}>
					{#each lyricLines as line, i (i)}
						<p class="lyric" class:active={i === activeLine} data-line={i}>{line.text}</p>
					{/each}
				</div>
			{:else if lyricsState === 'ready' && lyricPlain}
				<div class="scroll plain">
					<p class="lyric">{lyricPlain}</p>
				</div>
			{:else if lyricsState === 'ready'}
				<div class="missing">
					<p class="message">{lyricInstrumental ? '纯音乐' : '暂无歌词'}</p>
					<p class="hint">点按返回</p>
				</div>
			{:else if lyricsState === 'error'}
				<div class="missing">
					<p class="message">歌词加载失败</p>
					<p class="hint">点按返回</p>
				</div>
			{:else if lyricsState === 'none'}
				<div class="missing">
					<p class="message">暂无歌词</p>
					<p class="hint">点按返回</p>
				</div>
			{:else}
				<div class="missing">
					<p class="message">正在加载歌词…</p>
				</div>
			{/if}
		</div>
	{:else}
		<!-- A tap on the card, outside its buttons, turns it to the lyrics. -->
		<div
			class="body"
			class:idle={!now}
			role="button"
			tabindex="0"
			aria-label="显示歌词"
			onclick={(event) => {
				const target = event.target as Element | null;
				if (!target?.closest('button')) openLyrics();
			}}
			onkeydown={openKeydown}
		>
			<Cover
				{art}
				count={sessions?.length ?? 0}
				{index}
				onstep={step}
				onrestart={now?.can.seek ? () => send('restart') : undefined}
			/>
			<div class="info">
				<p class="title">{title}</p>
				{#if now?.artist}<p class="artist">{now.artist}</p>{/if}
				{#if now?.duration != null}
					<Progress {position} duration={now.duration} />
				{/if}
				<Controls {now} {playing} {send} />
			</div>
		</div>
	{/if}
{/if}

<style>
	/* cqh and cqw are relative to the cell of the widget, so all parts grow with the cell. */
	.body {
		display: flex;
		align-items: center;
		gap: min(7cqh, 5cqw);
		height: 100%;
		padding: min(8cqh, 8cqw);
		cursor: pointer;
		outline: none;
		-webkit-tap-highlight-color: transparent;
	}

	.info {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: min(3cqh, 2cqw);
		min-width: 0;
	}

	/* The child components use the rules that follow. `:where()` keeps their specificity low, so
	   a rule in a child component always overrides them. */
	:where(.body, .ambient) :global(p) {
		margin: 0;
	}

	:where(.body, .ambient) :global(button) {
		padding: 0;
		border: none;
		background: transparent;
		color: var(--card-foreground);
		cursor: pointer;
		transition: transform 0.1s;
	}

	:where(.body, .ambient) :global(button:not(:disabled):active) {
		transform: scale(0.9);
	}

	.title {
		display: -webkit-box;
		overflow: hidden;
		font-size: min(10cqh, 5.5cqw);
		font-weight: 600;
		line-height: 1.2;
		overflow-wrap: anywhere;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
	}

	.artist {
		overflow: hidden;
		color: var(--muted-foreground);
		font-size: min(8cqh, 4.5cqw);
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.idle .title,
	.idle .line {
		color: var(--muted-foreground);
	}

	/* Closed Ambient is one line. Its height sets the size of all parts, because it is much wider
	   than it is high. */
	.ambient {
		display: flex;
		align-items: center;
		gap: 20cqh;
		height: 100%;
		padding: 10cqh 16cqh;
	}

	.line {
		flex: 1;
		overflow: hidden;
		min-width: 0;
		font-size: 34cqh;
		font-weight: 600;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	/* ---------- Lyrics ---------- */
	.lyrics {
		display: flex;
		flex-direction: column;
		justify-content: center;
		height: 100%;
		padding: min(4cqh, 4cqw) min(7cqh, 5cqw);
		cursor: pointer;
		outline: none;
		-webkit-tap-highlight-color: transparent;
	}

	.scroll {
		position: relative;
		flex: 1;
		min-height: 0;
		padding: 38cqh 0;
		overflow-y: auto;
		text-align: center;
		scrollbar-width: none;
		-webkit-mask-image: linear-gradient(
			to bottom,
			transparent 0,
			#000 24%,
			#000 76%,
			transparent 100%
		);
		mask-image: linear-gradient(to bottom, transparent 0, #000 24%, #000 76%, transparent 100%);
	}

	.scroll::-webkit-scrollbar {
		display: none;
	}

	.lyric {
		margin: 0;
		padding: min(1.4cqh, 1.2cqw) 0;
		color: var(--muted-foreground);
		font-size: calc(min(7cqh, 4.2cqw) * var(--lyric-scale, 1));
		font-weight: 500;
		line-height: 1.35;
		opacity: 0.6;
		overflow-wrap: anywhere;
		transform: scale(0.95);
		transform-origin: center;
		transition:
			color 0.2s,
			opacity 0.2s,
			transform 0.2s;
	}

	.lyric.active {
		color: var(--card-foreground);
		font-weight: 700;
		opacity: 1;
		transform: scale(1.06);
	}

	/* Plain lyrics have no highlight; they read as a block of text. */
	.plain {
		padding: 6cqh 0;
	}

	.plain .lyric {
		opacity: 0.85;
		font-size: calc(min(6cqh, 3.6cqw) * var(--lyric-scale, 1));
		transform: none;
		white-space: pre-line;
	}

	.missing {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: min(3cqh, 2cqw);
		height: 100%;
		text-align: center;
	}

	.message {
		margin: 0;
		color: var(--muted-foreground);
		font-size: min(8cqh, 4.8cqw);
		font-weight: 500;
	}

	.hint {
		margin: 0;
		color: var(--muted-foreground);
		font-size: min(5cqh, 3cqw);
		opacity: 0.6;
	}

	/* In square and tall cells, the art is above the text, not next to it. */
	@container (aspect-ratio < 1.4) {
		.body {
			flex-direction: column;
			align-items: stretch;
			gap: min(5cqh, 5cqw);
		}

		.info {
			flex: none;
		}

		.title {
			font-size: min(6.5cqh, 8cqw);
		}

		.artist {
			font-size: min(5.5cqh, 6.5cqw);
		}
	}
</style>
