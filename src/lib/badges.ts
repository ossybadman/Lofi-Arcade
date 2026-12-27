import { useQuery } from '@tanstack/react-query';
import { GAME_KEYS } from '../../shared/games';
import { ON_CHAIN, ORIGINAL_PACKAGE_ID } from '../config';
import { dAppKit } from '../dapp-kit';
import type { EarnedBadge } from './api';
import { sortOut, type Collection } from './collection';

export const TIER_NAMES = ['Bronze', 'Silver', 'Gold'];

/** A light copy of the badge art, for the page. The badges on Sui point to the full size PNGs. */
export const badgeArt = (game: number, tier: number) => `badges/small/${GAME_KEYS[game]}-${TIER_NAMES[tier].toLowerCase()}.webp`;

/** On our own computers every badge is there to look at, with everything Lofi can wear. The live site is built without this. */
export const ALL_BADGES: EarnedBadge[] | undefined = import.meta.env.DEV ? GAME_KEYS.flatMap((_, game) => TIER_NAMES.map((_, tier) => ({ game, tier }))) : undefined;

async function fetchCollection(owner: string): Promise<Collection> {
	const page = (cursor: string | null) =>
		dAppKit.getClient().listOwnedObjects({ owner, type: `${ORIGINAL_PACKAGE_ID}::arcade::Badge`, include: { json: true }, cursor });
	let { objects, hasNextPage, cursor } = await page(null);
	const held = [...objects];
	while (hasNextPage) {
		({ objects, hasNextPage, cursor } = await page(cursor));
		held.push(...objects);
	}
	return sortOut(held);
}

export const collectionKey = (player: string | undefined) => ['collection', player];

export function useCollection(player: string | undefined) {
	return useQuery({
		queryKey: collectionKey(player),
		queryFn: () => (ALL_BADGES ? { badges: ALL_BADGES, items: [] } : fetchCollection(player!)),
		enabled: !!ALL_BADGES || (ON_CHAIN && !!player),
		staleTime: 60_000,
	});
}
