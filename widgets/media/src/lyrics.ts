import type { MediaInfo, WidgetApi } from '@edgestation/sdk';

/** One timed line of lyrics. `time` is in seconds from the start of the track. */
export interface LyricLine {
	time: number;
	text: string;
}

/** The lyrics of a track, timed (LRC) when a source has them, else plain text. */
export interface Lyrics {
	timed: LyricLine[];
	plain: string;
	instrumental: boolean;
	/** The name of the source that answered, for the log and for telling them apart. */
	source: string;
}

interface LrcLibRecord {
	trackName?: string;
	artistName?: string;
	instrumental?: boolean;
	syncedLyrics?: string | null;
	plainLyrics?: string | null;
	duration?: number | null;
}

interface QqSong {
	name?: string;
	mid?: string;
	singer?: string;
}

interface NeSong {
	id?: number;
	name?: string;
	artists?: { name?: string }[];
	ar?: { name?: string }[];
	duration?: number;
	dt?: number;
}

interface KugouCandidate {
	id?: string;
	accesskey?: string;
	song?: string;
	singer?: string;
	/** Milliseconds in the Kugou answer. */
	duration?: number;
}

/** Only Accept: the web view refuses to set forbidden headers such as User-Agent. */
const ACCEPT = { Accept: 'application/json' };
/** QQ Music answers the lyrics only when the request looks like it comes from its player page. */
const QQ_HEADERS = { ...ACCEPT, Referer: 'https://y.qq.com/portal/player.html' };
/** Kugou answers when the request looks like it comes from its own site. */
const KUGOU_HEADERS = { ...ACCEPT, Referer: 'https://www.kugou.com/' };

/** Parses LRC text into lines sorted by time. Lines with several stamps appear once per stamp. */
export function parseLrc(lrc: string): LyricLine[] {
	const lines: LyricLine[] = [];
	let offset = 0;
	for (const raw of lrc.split(/\r?\n/)) {
		const offsetMatch = raw.match(/^\[offset:\s*([+-]?\d+)\s*\]/i);
		if (offsetMatch) {
			offset = Number(offsetMatch[1]) / 1000;
			continue;
		}
		const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)];
		if (!stamps.length) continue;
		const text = raw.replace(/\[[^\]]*\]/g, '').trim();
		if (!text) continue;
		for (const stamp of stamps) {
			const fraction = stamp[3] ? Number(`0.${stamp[3]}`) : 0;
			lines.push({
				time: Number(stamp[1]) * 60 + Number(stamp[2]) + fraction - offset,
				text
			});
		}
	}
	return lines.sort((a, b) => a.time - b.time);
}

/** Turns LRC text into lyrics: timed lines when it has stamps, else the remaining text. */
function fromLrc(lrc: string, source: string): Lyrics | null {
	const timed = parseLrc(lrc);
	if (timed.length) return { timed, plain: '', instrumental: false, source };
	const plain = lrc
		.split(/\r?\n/)
		.filter((line) => !/^\s*\[[a-zA-Z]+:.*\]\s*$/.test(line))
		.join('\n')
		.trim();
	if (!plain) return null;
	return { timed: [], plain, instrumental: false, source };
}

function toLrclibLyrics(record: LrcLibRecord): Lyrics | null {
	const timed = record.syncedLyrics ? parseLrc(record.syncedLyrics) : [];
	const plain = (record.plainLyrics ?? '').trim();
	if (!timed.length && !plain && record.instrumental !== true) return null;
	return { timed, plain, instrumental: record.instrumental === true, source: 'LRCLIB' };
}

async function readJson(
	api: WidgetApi,
	url: string,
	headers: Record<string, string> = ACCEPT
): Promise<unknown> {
	const response = await api.fetch(url, { headers });
	if (!response.ok) return null;
	try {
		return await response.json();
	} catch {
		return null;
	}
}

/** Strips spaces, punctuation and case, so titles can be compared across sources. */
function fold(text: string): string {
	return text
		.toLowerCase()
		.replace(/[\s\-_()（）【】\[\]·.,，。!！?？'"’“”&/、:：~～]/g, '');
}

/** 3 for the same title, 2 when one title starts with the other, 1 when one contains the other. */
function titleScore(name: string, title: string): number {
	const a = fold(name);
	const b = fold(title);
	if (!a || !b) return 0;
	if (a === b) return 3;
	if (a.startsWith(b) || b.startsWith(a)) return 2;
	if (a.includes(b) || b.includes(a)) return 1;
	return 0;
}

function artistMatches(names: string, artist: string): boolean {
	const a = fold(names);
	const b = fold(artist);
	if (!a || !b) return false;
	return a.includes(b) || b.includes(a);
}

/** Players that do not know the artist send text like this; only an exact title can match then. */
function unknownArtist(artist: string): boolean {
	return /^(未知(艺术家|歌手|艺人)?|unknown( artist)?|various artists|va)$/i.test(artist.trim());
}

/** Karaoke, instrumental and ringtone edits carry no lyrics, or not the ones that play. */
const INSTRUMENTAL = /(伴奏|纯音乐|instrumental|karaoke|卡拉\s*ok|消音|铃声)/i;
/** Other versions have their own timing (or wording), so the plain version wins over them. */
const VARIANT_WORDS = [
	'live',
	'现场',
	'演唱会',
	'remix',
	'dj',
	'混音',
	'翻唱',
	'cover',
	'加速',
	'降速',
	'升调',
	'降调',
	'串烧',
	'medley'
];

function hasWord(text: string, word: string): boolean {
	if (/^[a-z]+$/.test(word)) return new RegExp(`\\b${word}\\b`).test(text);
	return text.includes(word);
}

function versionPenalty(candidate: string, wanted: string): number {
	const c = candidate.toLowerCase();
	const w = wanted.toLowerCase();
	let penalty = 0;
	for (const word of VARIANT_WORDS) {
		if (hasWord(c, word) && !hasWord(w, word)) penalty += 15;
	}
	return penalty;
}

/**
 * Scores a search result against the playing track, or null when it is not that song.
 * The artist has to be the same: other artists often have a song with the same title.
 */
function matchScore(
	name: string,
	singers: string,
	durationSec: number | null,
	info: MediaInfo
): number | null {
	const title = titleScore(name, info.title);
	if (title < 1) return null;
	if (unknownArtist(info.artist)) {
		if (title < 3) return null;
	} else if (!artistMatches(singers, info.artist)) {
		return null;
	}
	if (INSTRUMENTAL.test(name) && !INSTRUMENTAL.test(info.title)) return null;
	let score = title * 20 - versionPenalty(name, info.title);
	if (durationSec != null && info.duration != null) {
		const gap = Math.abs(durationSec - info.duration);
		// A version with a different name must at least be about as long as what plays.
		if (gap > 30 && title < 3) return null;
		score += Math.max(0, 12 - gap);
	}
	return score;
}

function lrclibMatches(record: LrcLibRecord, info: MediaInfo): boolean {
	if (record.trackName && INSTRUMENTAL.test(record.trackName) && !INSTRUMENTAL.test(info.title)) {
		return false;
	}
	if (record.artistName && !artistMatches(record.artistName, info.artist)) return false;
	if (record.trackName && titleScore(record.trackName, info.title) < 1) return false;
	return true;
}

/** LRCLIB: an open lyrics database, strong on English and Japanese songs with synced lyrics. */
async function fromLrclib(api: WidgetApi, info: MediaInfo): Promise<Lyrics | null> {
	const exact = new URLSearchParams({ track_name: info.title, artist_name: info.artist });
	if (info.album) exact.set('album_name', info.album);
	if (info.duration != null) exact.set('duration', String(Math.round(info.duration)));
	const found = await readJson(api, `https://lrclib.net/api/get?${exact}`);
	let plain: Lyrics | null = null;
	if (found && typeof found === 'object') {
		const record = found as LrcLibRecord;
		if (lrclibMatches(record, info)) {
			const lyrics = toLrclibLyrics(record);
			if (lyrics?.timed.length) return lyrics;
			if (lyrics) plain = lyrics;
		}
	}

	const query = new URLSearchParams({ track_name: info.title, artist_name: info.artist });
	const list = await readJson(api, `https://lrclib.net/api/search?${query}`);
	if (!Array.isArray(list)) return plain;
	const candidates = (list as LrcLibRecord[])
		.filter((item) => lrclibMatches(item, info))
		.map((item) => ({ item, lyrics: toLrclibLyrics(item) }))
		.filter((entry): entry is { item: LrcLibRecord; lyrics: Lyrics } => entry.lyrics !== null);
	const score = (item: LrcLibRecord) => {
		const gap =
			info.duration != null && item.duration != null ? Math.abs(item.duration - info.duration) : 30;
		return (
			(item.syncedLyrics ? 0 : 1000) +
			gap +
			versionPenalty(item.trackName ?? '', info.title) * 4
		);
	};
	candidates.sort((a, b) => score(a.item) - score(b.item));
	const timed = candidates.find((entry) => entry.lyrics.timed.length);
	if (timed) return timed.lyrics;
	return plain ?? candidates[0]?.lyrics ?? null;
}

/** QQ Music: its search box suggests songs by title and artist, and its player carries the LRC. */
async function fromQq(api: WidgetApi, info: MediaInfo): Promise<Lyrics | null> {
	const key = `${info.title} ${info.artist}`.trim();
	const search = new URLSearchParams({
		key,
		format: 'json',
		inCharset: 'utf8',
		outCharset: 'utf-8'
	});
	const data = (await readJson(
		api,
		`https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg?${search}`
	)) as { data?: { song?: { itemlist?: QqSong[] } } } | null;
	const list = data?.data?.song?.itemlist;
	if (!Array.isArray(list)) return null;
	const ranked = list
		.map((song) => ({
			song,
			score: matchScore(song.name ?? '', song.singer ?? '', null, info)
		}))
		.filter(
			(item): item is { song: QqSong; score: number } => item.score !== null && !!item.song.mid
		)
		.sort((a, b) => b.score - a.score);

	let plain: Lyrics | null = null;
	for (const { song } of ranked.slice(0, 3)) {
		const query = new URLSearchParams({
			songmid: song.mid ?? '',
			format: 'json',
			nobase64: '1'
		});
		const lyric = (await readJson(
			api,
			`https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?${query}`,
			QQ_HEADERS
		)) as { lyric?: string } | null;
		if (typeof lyric?.lyric === 'string' && lyric.lyric.trim()) {
			const lyrics = fromLrc(lyric.lyric, 'QQ音乐');
			if (lyrics?.timed.length) return lyrics;
			if (lyrics && !plain) plain = lyrics;
		}
	}
	return plain;
}

/** NetEase Cloud Music: a large Chinese catalogue with timed LRC, including many indie songs. */
async function fromNetease(api: WidgetApi, info: MediaInfo): Promise<Lyrics | null> {
	const query = new URLSearchParams({
		s: `${info.title} ${info.artist}`.trim(),
		type: '1',
		limit: '15',
		offset: '0'
	});
	const data = (await readJson(
		api,
		`https://music.163.com/api/search/get/web?${query}`
	)) as { result?: { songs?: NeSong[] } } | null;
	const list = data?.result?.songs;
	if (!Array.isArray(list)) return null;
	const ranked = list
		.map((song) => {
			const artists = (song.artists ?? song.ar ?? []).map((a) => a.name ?? '').join(' ');
			const raw = song.duration ?? song.dt;
			const duration = raw != null ? raw / 1000 : null;
			return { song, score: matchScore(song.name ?? '', artists, duration, info) };
		})
		.filter(
			(item): item is { song: NeSong; score: number } => item.score !== null && item.song.id != null
		)
		.sort((a, b) => b.score - a.score);

	let plain: Lyrics | null = null;
	for (const { song } of ranked.slice(0, 3)) {
		const lyric = (await readJson(
			api,
			`https://music.163.com/api/song/lyric?id=${song.id}&lv=1&kv=1&tv=-1`
		)) as { nolyric?: boolean; lrc?: { lyric?: string } } | null;
		if (!lyric) continue;
		if (lyric.nolyric === true) {
			if (!plain) plain = { timed: [], plain: '', instrumental: true, source: '网易云音乐' };
			continue;
		}
		if (typeof lyric.lrc?.lyric === 'string' && lyric.lrc.lyric.trim()) {
			const lyrics = fromLrc(lyric.lrc.lyric, '网易云音乐');
			if (lyrics?.timed.length) return lyrics;
			if (lyrics && !plain) plain = lyrics;
		}
	}
	return plain;
}

/** Keywords to try at Kugou: its search likes the bare title without a bracketed suffix. */
function kugouKeywords(info: MediaInfo): string[] {
	const title = info.title.trim();
	const core = title
		.replace(/[（(\[【][^）)\]】]*[）)\]】]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	const keys = [`${title} ${info.artist}`.trim()];
	if (core && core !== title) keys.push(`${core} ${info.artist}`.trim());
	return [...new Set(keys)];
}

function decodeBase64Utf8(value: string): string {
	const binary = atob(value.replace(/\s+/g, ''));
	const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
	return new TextDecoder('utf-8').decode(bytes);
}

/** Kugou: many exclusive and short-video songs show up there, with LRC from its community. */
async function fromKugou(api: WidgetApi, info: MediaInfo): Promise<Lyrics | null> {
	let plain: Lyrics | null = null;
	const tried = new Set<string>();
	for (const keyword of kugouKeywords(info)) {
		const search = new URLSearchParams({ ver: '1', man: 'yes', client: 'mobi', keyword });
		const data = (await readJson(
			api,
			`https://krcs.kugou.com/search?${search}`,
			KUGOU_HEADERS
		)) as { candidates?: KugouCandidate[] } | null;
		const list = data?.candidates;
		if (!Array.isArray(list)) continue;
		const ranked = list
			.map((candidate) => {
				const duration = candidate.duration != null ? candidate.duration / 1000 : null;
				return {
					candidate,
					score: matchScore(candidate.song ?? '', candidate.singer ?? '', duration, info)
				};
			})
			.filter(
				(item): item is { candidate: KugouCandidate; score: number } =>
					item.score !== null && !!item.candidate.id && !!item.candidate.accesskey
			)
			.sort((a, b) => b.score - a.score);

		for (const { candidate } of ranked.slice(0, 3)) {
			const id = candidate.id ?? '';
			if (tried.has(id)) continue;
			tried.add(id);
			const download = new URLSearchParams({
				ver: '1',
				client: 'pc',
				id,
				accesskey: candidate.accesskey ?? '',
				fmt: 'lrc',
				charset: 'utf8'
			});
			const file = (await readJson(
				api,
				`https://lyrics.kugou.com/download?${download}`,
				KUGOU_HEADERS
			)) as { content?: string } | null;
			if (typeof file?.content !== 'string' || !file.content) continue;
			let lrc: string;
			try {
				lrc = decodeBase64Utf8(file.content);
			} catch {
				continue;
			}
			const lyrics = fromLrc(lrc, '酷狗音乐');
			if (lyrics?.timed.length) return lyrics;
			if (lyrics && !plain) plain = lyrics;
		}
	}
	return plain;
}

/** True for a Chinese track: Han characters, without the kana that Japanese titles carry. */
function isChinese(info: MediaInfo): boolean {
	const text = `${info.title} ${info.artist}`;
	return /[\u4e00-\u9fff]/.test(text) && !/[\u3040-\u30ff]/.test(text);
}

/**
 * Looks lyrics up in several free sources: LRCLIB, QQ Music, NetEase Cloud Music and Kugou.
 * Chinese songs ask the Chinese sources first, whose LRC is in simplified characters and
 * follows the official release; other songs ask LRCLIB first, where it is strongest. A candidate
 * has to be the same song by the same artist; a shared title is not enough. Timed lyrics from
 * any source win over plain text; plain text is kept as a fallback. Resolves `null` when nothing
 * is found, and throws when every source failed.
 */
export async function fetchLyrics(api: WidgetApi, info: MediaInfo): Promise<Lyrics | null> {
	if (!info.title.trim() || !info.artist.trim()) return null;
	let plain: Lyrics | null = null;
	let answered = 0;
	let failed = 0;
	const sources = isChinese(info)
		? [fromQq, fromNetease, fromKugou, fromLrclib]
		: [fromLrclib, fromQq, fromNetease, fromKugou];
	for (const source of sources) {
		try {
			const found = await source(api, info);
			answered++;
			if (found?.timed.length) return found;
			if (found && found.plain && !plain) plain = found;
			if (found?.instrumental && !plain) plain = found;
		} catch (error) {
			failed++;
			console.warn('lyrics source failed', error);
		}
	}
	if (answered === 0 && failed > 0) throw new Error('every lyrics source failed');
	return plain;
}
