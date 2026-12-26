import { GAME_ID } from '../../shared/games';
import { GAME_IDS } from '../games/types';
import type { EarnedBadge } from './api';

/** The badge that stands for a player: the highest they have, and the first game in the menu when two are equal. */
export function bestBadge(badges: EarnedBadge[]): EarnedBadge | undefined {
	const place = (b: EarnedBadge) => GAME_IDS.findIndex((id) => GAME_ID[id] === b.game);
	return [...badges].sort((a, b) => b.tier - a.tier || place(a) - place(b))[0];
}
