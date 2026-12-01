export type GameKey = 'runner' | 'stack' | 'hop' | 'slide' | 'glide';
/** Index = on-chain game id. Order must match the Move contract. */
export const GAME_KEYS: GameKey[] = ['runner', 'stack', 'hop', 'slide', 'glide'];
export const GAME_ID: Record<GameKey, number> = { runner: 0, stack: 1, hop: 2, slide: 3, glide: 4 };

/**
 * The most points a fair run can earn in a given time. The server refuses to
 * sign a score above this, so a tampered client cannot post huge scores.
 *
 * Avalanche Run: at most ~37 m/s of distance, a few flakes (25) and one jump (50) per second.
 * Snowball Stack: a drop takes at least ~0.35 s and is worth at most 1 + 3 (perfect) + 3 (golden).
 * Iceberg Hop: a jump takes 0.62 s and is worth at most ~3 floes + 5 combo + 5 fish.
 * Slippery Slope: a 90 s round; a puzzle takes at least ~0.85 s and is worth at most 5 + 2 flakes.
 * Blizzard Glide: at most 33 m/s plus roughly one flake (10) per second.
 */
export function maxPlausibleScore(game: GameKey, elapsedMs: number): number {
	const s = Math.max(0, elapsedMs) / 1000;
	switch (game) {
		case 'runner':
			return Math.floor(200 * s + 150);
		case 'stack':
			return Math.floor((s / 0.35) * 7 + 10);
		case 'hop':
			return Math.floor((s / 0.6) * 14 + 10);
		case 'slide':
			return Math.floor(Math.min((s / 0.85) * 7, (95 / 0.85) * 7) + 10);
		case 'glide':
			return Math.floor(50 * s + 50);
	}
}

/** Shortest run the server accepts, in ms. */
export const MIN_RUN_MS = 1500;
/** Longest gap between starting and finishing a run, in ms. */
export const MAX_RUN_MS = 60 * 60 * 1000;
