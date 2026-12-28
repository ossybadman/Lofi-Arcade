import type { Sfx } from './audio';

export type GameId = 'runner' | 'stack' | 'hop' | 'slide' | 'glide';
export const GAME_INDEX: Record<GameId, number> = { runner: 0, stack: 1, hop: 2, slide: 3, glide: 4 };
/** Menu, arrow key and leaderboard order. Display only: on-chain ids come from GAME_INDEX. */
export const GAME_IDS: GameId[] = ['runner', 'slide', 'stack', 'glide', 'hop'];
export const GAME_NAMES: Record<GameId, string> = {
	runner: 'Avalanche Run',
	stack: 'Snowball Stack',
	hop: 'Iceberg Hop',
	slide: 'Slippery Slope',
	glide: 'Blizzard Glide',
};

/**
 * Smallest logical view. The canvas fills the window and is scaled so the view is
 * at least W by H logical pixels; wider or taller windows simply show more of the world.
 */
export const W = 360;
export const H = 540;

export type GameState = 'idle' | 'play' | 'paused' | 'ending' | 'over';

export interface RunStat {
	label: string;
	value: string;
}

export interface RunResult {
	game: GameId;
	score: number;
	durationMs: number;
	headline: string;
	stats: RunStat[];
}

export interface GameHost {
	sfx: Sfx;
	onOver(result: RunResult): void;
}

export interface Game {
	readonly id: GameId;
	state: GameState;
	/** The best to beat, set before a run starts: a flag stands where that run ended. 0 while there is none. */
	best: number;
	reset(): void;
	start(): void;
	/** Set the logical view size (always at least W by H), and how far up its bottom edge the footer's words reach. */
	resize(w: number, h: number, foot?: number): void;
	/** True while the footer lies on bright snow, where its words must be dark. */
	readonly snowy: boolean;
	/** True while the game lays the sheet of grain itself (laySheet in snow.ts), so the walls of its world take it along as they move past. */
	readonly ownGrain?: boolean;
	update(dt: number): void;
	draw(c: CanvasRenderingContext2D, t: number, dt: number): void;
	pointerDown(x: number, y: number): void;
	pointerMove(x: number, y: number): void;
	pointerUp(x?: number, y?: number): void;
	/** Returns true when the key was used by the game. `again` is true while a key is held down and the keyboard repeats it. */
	keyDown(key: string, again?: boolean): boolean;
	keyUp(key: string): void;
	releaseInput(): void;
}
