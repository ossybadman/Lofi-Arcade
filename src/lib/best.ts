import type { GameKey } from '../../shared/games';

const written = new Intl.NumberFormat('en-US');
/** A score as every screen writes it, whatever language the browser speaks: 12,345. */
export const points = (score: number) => written.format(score);

/** The best line on the menu. Every game has one, 0 until it is played. It waits only while a signed in player's best is on its way. */
export const bestLine = (best: number, loading: boolean) => (best > 0 || !loading ? `Best ${points(best)}` : '\u00a0');

/** Where a best is kept in this browser. Every account has its own, and so has whoever plays signed out. */
const place = (game: GameKey, player: string | undefined) => `lofi-best-${game}${player ? `-${player}` : ''}`;

export function readBest(game: GameKey, player: string | undefined) {
	try {
		return Number(localStorage.getItem(place(game, player))) || 0;
	} catch {
		return 0;
	}
}

/** Keep a score, if it is this player's best in this browser. */
export function keepBest(game: GameKey, score: number, player: string | undefined) {
	if (score <= readBest(game, player)) return;
	try {
		localStorage.setItem(place(game, player), String(score));
	} catch {
		/* storage unavailable */
	}
}
