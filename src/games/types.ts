import type { Sfx } from './audio';

export type GameId = 'runner' | 'stack';
export const GAME_INDEX: Record<GameId, number> = { runner: 0, stack: 1 };
export const GAME_IDS: GameId[] = ['runner', 'stack'];
export const GAME_NAMES: Record<GameId, string> = { runner: 'Avalanche Run', stack: 'Snowball Stack' };

/** Logical canvas size. The canvas is scaled to fit the screen. */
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
	reset(): void;
	start(): void;
	update(dt: number): void;
	draw(c: CanvasRenderingContext2D, t: number, dt: number): void;
	pointerDown(x: number, y: number): void;
	pointerMove(x: number, y: number): void;
	pointerUp(): void;
	/** Returns true when the key was used by the game. */
	keyDown(key: string): boolean;
	keyUp(key: string): void;
	releaseInput(): void;
}
