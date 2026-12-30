import type { Transaction } from '@mysten/sui/transactions';
import { GAME_ID, GAME_KEYS, type GameKey } from '../shared/games.js';

/** The scores for the Bronze, Silver and Gold badge of each game: a good first try, a good day, and a very good run. */
export const BADGE_SCORES: Record<GameKey, [bronze: number, silver: number, gold: number]> = {
	runner: [1000, 2500, 5000],
	slide: [100, 250, 500],
	stack: [20, 60, 120],
	glide: [500, 1250, 2500],
	hop: [25, 60, 100],
};

/** The calls that give them to the arcade. They count from the next run on; badges already earned stay. */
export function setBadgeScores(tx: Transaction, { packageId, adminCapId, arcadeId }: { packageId: string; adminCapId: string; arcadeId: string }) {
	for (const game of GAME_KEYS)
		tx.moveCall({
			target: `${packageId}::arcade::set_badge_tiers`,
			arguments: [tx.object(adminCapId), tx.object(arcadeId), tx.pure.u8(GAME_ID[game]), tx.pure.vector('u64', BADGE_SCORES[game])],
		});
}
