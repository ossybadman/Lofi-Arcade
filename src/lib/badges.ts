import { useQuery } from '@tanstack/react-query';
import { GAME_KEYS } from '../../shared/games';
import { ON_CHAIN, ORIGINAL_PACKAGE_ID } from '../config';
import { dAppKit } from '../dapp-kit';
import type { EarnedBadge } from './api';

export const TIER_NAMES = ['Bronze', 'Silver', 'Gold'];

/** A light copy of the badge art, for the page. The badges on Sui point to the full size PNGs. */
export const badgeArt = (game: number, tier: number) => `badges/small/${GAME_KEYS[game]}-${TIER_NAMES[tier].toLowerCase()}.webp`;

/** The badges a player holds on Sui. */
async function fetchBadges(player: string): Promise<EarnedBadge[]> {
	const { objects } = await dAppKit.getClient().listOwnedObjects({
		owner: player,
		type: `${ORIGINAL_PACKAGE_ID}::arcade::Badge`,
		include: { json: true },
	});
	return objects.map((o) => ({ game: Number(o.json?.game), tier: Number(o.json?.tier) }));
}

export const badgesKey = (player: string | undefined) => ['badges', player];

export function useBadges(player: string | undefined) {
	return useQuery({
		queryKey: badgesKey(player),
		queryFn: () => fetchBadges(player!),
		enabled: ON_CHAIN && !!player,
		staleTime: 60_000,
	});
}
