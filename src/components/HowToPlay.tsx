import { GAME_NAMES, type GameId } from '../games/types';

/** Short rules for each game, shown in the About drawer for the game the player is on. */
const RULES: Record<GameId, string[]> = {
	runner: ['Steer to dodge trees, ice and snowballs.', 'Trampolines give big air.', 'Hits let the avalanche catch up.'],
	stack: ['Tap to drop the snowball.', 'Land it in the middle for a Perfect.', 'Keep the tower balanced.'],
	hop: ['Hold to charge, release to jump.', 'Land in the middle for a Perfect.', 'Cracked floes sink fast.'],
	slide: ['Lofi slides until something stops him.', 'Grab every coin, then reach the cave.', 'Moves are limited.'],
	glide: ['Hold to climb, release to dive.', 'Avoid the walls and icicles.'],
};

export function HowToPlay({ gameId }: { gameId: GameId }) {
	return (
		<section className="panel how-to" aria-label={`How to play ${GAME_NAMES[gameId]}`}>
			<h2>How to play</h2>
			<ol>
				{RULES[gameId].map((s) => (
					<li key={s}>{s}</li>
				))}
			</ol>
		</section>
	);
}
