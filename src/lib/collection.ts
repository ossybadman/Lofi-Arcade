import { GAME_ID } from '../../shared/games';
import type { Item } from '../games/outfit';
import type { EarnedBadge } from './api';

/** What a player holds on Sui: their badges, and the things for Lofi to wear that came with them. */
export interface Collection {
	badges: EarnedBadge[];
	/** the names of the things */
	items: string[];
}

/** Both are one kind of NFT there, which makes them one collection. The folder of its picture says which of the two it is. */
export function sortOut(held: { json: Record<string, unknown> | null }[]): Collection {
	const [badges, items] = [false, true].map((worn) => held.filter(({ json }) => String(json?.image_url).includes('/items/') === worn));
	return { badges: badges.map(({ json }) => ({ game: Number(json?.game), tier: Number(json?.tier) })), items: items.map(({ json }) => String(json?.name)) };
}

/**
 * Whether a player can dress him in a thing. They can with the badge it comes with, and with the thing itself:
 * it is an NFT, so another player may have passed it on.
 */
export const opens = ({ badges, items }: Collection) => ({ name, game, tier }: Item) => items.includes(name) || badges.some((it) => it.game === GAME_ID[game] && it.tier === tier);
