import type { GameKey } from './games.js';

export interface ScoreEntry {
	player: string;
	score: number;
	at: number;
}

export interface GameSnapshot {
	plays: number;
	players: number;
	topScore: number;
	/** Best score per player, highest first, capped at 100 entries. */
	top: ScoreEntry[];
	/** Best score of every player, used to merge the next snapshot. */
	bests: Record<string, { score: number; at: number }>;
	/** Runs recorded per UTC day, "YYYY-MM-DD" -> count. */
	playsByDay: Record<string, number>;
}

/** The JSON document stored on Walrus for each leaderboard snapshot. */
export interface LeaderboardSnapshot {
	version: 1;
	network: string;
	packageId: string;
	arcadeId: string;
	generatedAt: number;
	/** Event cursor to continue from in the next snapshot. */
	cursor: string | null;
	eventsProcessed: number;
	previousBlobId: string | null;
	games: Record<GameKey, GameSnapshot>;
}

export function emptyGame(): GameSnapshot {
	return { plays: 0, players: 0, topScore: 0, top: [], bests: {}, playsByDay: {} };
}

export function emptySnapshot(network: string, packageId: string, arcadeId: string): LeaderboardSnapshot {
	return {
		version: 1,
		network,
		packageId,
		arcadeId,
		generatedAt: 0,
		cursor: null,
		eventsProcessed: 0,
		previousBlobId: null,
		games: { runner: emptyGame(), stack: emptyGame(), hop: emptyGame(), slide: emptyGame(), glide: emptyGame() },
	};
}
