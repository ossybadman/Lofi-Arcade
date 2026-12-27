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
 * Slippery Slope: no clock; a puzzle takes at least ~0.85 s (one slide and a short look at the next one) and is worth
 *   at most (3 solve + 2 par + 3 coins) times the multiplier (x1 for puzzles 1 to 10, rising to x4),
 *   plus a streak bonus of up to 5.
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
		case 'slide': {
			const puzzles = Math.floor(s / 0.85) + 1;
			let max = 10;
			for (let i = 0; i < puzzles; i++) max += 8 * Math.min(4, 1 + Math.floor(i / 10)) + 5;
			return max;
		}
		case 'glide':
			return Math.floor(50 * s + 50);
	}
}

/** Shortest run the server accepts, in ms. */
export const MIN_RUN_MS = 1500;
/** The most time a run is given credit for when its score is checked, in ms. */
export const MAX_RUN_MS = 60 * 60 * 1000;
