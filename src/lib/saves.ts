import type { GameKey } from '../../shared/games';
import { finishRun, startRun, type EarnedBadge } from './api';

export interface FinishedRun {
	game: GameKey;
	score: number;
	/** The account the score is for. */
	player: string;
	/** When it ended, in ms. Tells the runs on this device apart. */
	at: number;
	/** From startRun. Null when the server could not be reached during the run: it gets one later. */
	token: string | null;
}

/**
 * Finished runs that the arcade has not confirmed yet. A run stays on the device until it has, so closing the page,
 * losing the connection or a server hiccup never costs a score: the next save or the next visit sends what is left.
 */
const KEY = 'lofi-unsaved';

function unsaved(): FinishedRun[] {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? '[]') as FinishedRun[];
	} catch {
		return [];
	}
}

function keep(runs: FinishedRun[]) {
	try {
		if (runs.length) localStorage.setItem(KEY, JSON.stringify(runs.slice(-50)));
		else localStorage.removeItem(KEY);
	} catch {
		/* storage unavailable: the run is still sent, it just cannot wait for another visit */
	}
}

const others = (run: FinishedRun) => unsaved().filter((r) => r.at !== run.at);

/** Saving is handled for the player: try a few times, and never show a failure. */
export async function quietly<T>(job: () => Promise<T>): Promise<T | null> {
	for (let attempt = 1; attempt <= 4; attempt++) {
		try {
			return await job();
		} catch (e) {
			console.error('Saving the score, attempt', attempt, e);
			await new Promise((r) => setTimeout(r, 1500 * attempt));
		}
	}
	return null;
}

/** Runs this page is sending right now, by the time they ended. */
const sending = new Set<number>();

/**
 * Save a finished run. Returns the badges it earned, or null if it is still waiting to be saved.
 * `token` is the run's token while its request may still be on the way.
 */
export async function saveRun(run: FinishedRun, token?: Promise<string | null>): Promise<EarnedBadge[] | null> {
	if (sending.has(run.at)) return null;
	sending.add(run.at);
	// nothing may wait before this, and with a token nothing holds up the first request: the page can be closing
	keep([...others(run), run]);
	if (token) run.token = await token;
	const badges = await quietly(async () => {
		// a token from now on works too, once it is old enough for the score
		run.token ??= (await startRun(run.game)).token;
		keep([...others(run), run]);
		try {
			return (await finishRun(run.token, run.score, run.player)).badges;
		} catch (e) {
			if ((e as { status?: number }).status === 400) return []; // it can never be saved, so stop asking
			throw e;
		}
	});
	sending.delete(run.at);
	if (badges) {
		keep(others(run));
		void sendUnsaved(); // saving works right now, so send what an earlier problem left behind
	}
	return badges;
}

/** The waiting runs that are going out right now. */
let round: Promise<boolean> | null = null;

/**
 * Send the runs that are still waiting. Returns whether any of them were saved.
 * They go one at a time: a browser only sends a few requests to a server at once, and with many runs waiting
 * the page's own pictures, such as Lofi's head, would have to queue behind them.
 */
export function sendUnsaved(): Promise<boolean> {
	round ??= sendInTurn().finally(() => {
		round = null;
	});
	return round;
}

async function sendInTurn(): Promise<boolean> {
	let saved = false;
	for (const run of unsaved()) if (await saveRun(run)) saved = true;
	return saved;
}
