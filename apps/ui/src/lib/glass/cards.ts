import { getContext, setContext } from 'svelte';

export interface GlassCards {
	readonly on: boolean;
	add(card: HTMLElement): () => void;
}

const KEY = Symbol('glass cards');

export const setGlassCards = (cards: GlassCards) => setContext(KEY, cards);

export const getGlassCards = () => getContext<GlassCards | undefined>(KEY);
