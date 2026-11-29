import type { GameKey } from './games.js';
import { emptyGame, type LeaderboardSnapshot } from './snapshot.js';

export interface ScoreEvent {
	player: string;
	game: number;
	score: number;
	timestampMs: number;
}

const TOP_N = 100;
const DAYS_KEPT = 120;

/** Merge new ScoreSubmitted events into a snapshot. Pure, so it can be unit tested. */
export function applyEvents(prev: LeaderboardSnapshot, events: ScoreEvent[]): LeaderboardSnapshot {
	const snap: LeaderboardSnapshot = structuredClone(prev);
	for (const ev of events) {
		const key: GameKey = ev.game === 0 ? 'runner' : 'stack';
		const g = (snap.games[key] ??= emptyGame());
		g.plays += 1;
		const day = new Date(ev.timestampMs || Date.now()).toISOString().slice(0, 10);
		g.playsByDay[day] = (g.playsByDay[day] ?? 0) + 1;
		const player = ev.player.toLowerCase();
		const current = g.bests[player];
		if (!current) g.players += 1;
		if (!current || ev.score > current.score) g.bests[player] = { score: ev.score, at: ev.timestampMs };
		if (ev.score > g.topScore) g.topScore = ev.score;
	}
	snap.eventsProcessed += events.length;
	for (const g of Object.values(snap.games)) {
		g.top = Object.entries(g.bests)
			.map(([player, b]) => ({ player, score: b.score, at: b.at }))
			.sort((a, b) => b.score - a.score || a.at - b.at)
			.slice(0, TOP_N);
		const days = Object.keys(g.playsByDay).sort();
		for (const d of days.slice(0, Math.max(0, days.length - DAYS_KEPT))) delete g.playsByDay[d];
	}
	return snap;
}

export function parseScoreEvent(json: Record<string, unknown> | null): ScoreEvent | null {
	if (!json) return null;
	const player = typeof json.player === 'string' ? json.player : '';
	const game = Number(json.game);
	const score = Number(json.score);
	const timestampMs = Number(json.timestamp_ms ?? 0);
	if (!player || !Number.isFinite(game) || !Number.isFinite(score)) return null;
	return { player, game, score, timestampMs };
}
