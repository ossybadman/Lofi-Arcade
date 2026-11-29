export type GameKey = 'runner' | 'stack';
export const GAME_KEYS: GameKey[] = ['runner', 'stack'];
export const GAME_ID: Record<GameKey, number> = { runner: 0, stack: 1 };

/**
 * The most points a fair run can earn in a given time. The server refuses to
 * sign a score above this, so a tampered client cannot post huge scores.
 *
 * Avalanche Run: at most ~37 m/s of distance, a few flakes (25) and one jump (50) per second.
 * Snowball Stack: a drop takes at least ~0.35 s and is worth at most 1 + 3 (perfect) + 3 (golden).
 */
export function maxPlausibleScore(game: GameKey, elapsedMs: number): number {
	const s = Math.max(0, elapsedMs) / 1000;
	if (game === 'runner') return Math.floor(200 * s + 150);
	return Math.floor((s / 0.35) * 7 + 10);
}

/** Shortest run the server accepts, in ms. */
export const MIN_RUN_MS = 1500;
/** Longest gap between starting and finishing a run, in ms. */
export const MAX_RUN_MS = 60 * 60 * 1000;
