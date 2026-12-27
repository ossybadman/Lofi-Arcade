import { GAME_NAMES, type GameId } from '../games/types';

/** A one line description of each game, shown under Play with Lofi in the About drawer. */
export const ABOUT: Record<GameId, string> = {
	runner: 'Ski down the mountain with Lofi and outrun the avalanche behind him.',
	hop: 'Hop Lofi across the floating ice before the floes crack and sink.',
	stack: 'Drop snowballs to build the tallest tower you can without it toppling.',
	glide: 'Glide through the ice cave with Lofi without touching the walls.',
	slide: 'Slide Lofi across the ice to grab every coin, then reach the door.',
};

/** Short rules for each game, shown in the About drawer for the game the player is on. */
const RULES: Record<GameId, string[]> = {
	runner: ['Steer to dodge trees, rocks and snowballs.', 'Pillows give big air, frozen puddles make you fast.', 'Hits let the avalanche catch up.'],
	stack: ['Tap to drop the snowball.', 'Land it in the middle for a Perfect.', 'Keep the tower balanced.'],
	hop: ['Hold to charge, release to jump.', 'Land in the middle for a Perfect.', 'Cracked floes sink fast.'],
	slide: ['Lofi slides until something stops him.', 'Grab every coin, then reach the door.', 'Moves are limited.'],
	glide: ['Hold to climb, release to dive.', 'Avoid the walls and icicles.'],
};

export function HowToPlay({ gameId }: { gameId: GameId }) {
	return (
		<section className="how-to" aria-label={`How to play ${GAME_NAMES[gameId]}`}>
			<h2>How to play</h2>
			<ul>
				{RULES[gameId].map((s) => (
					<li key={s}>{s}</li>
				))}
			</ul>
		</section>
	);
}
