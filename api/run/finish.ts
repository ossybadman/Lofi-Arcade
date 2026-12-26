import { GAME_ID, MAX_RUN_MS, MIN_RUN_MS, maxPlausibleScore } from '../../shared/games.js';
import { env } from '../_lib/env.js';
import { afterResponse, fail, isSuiAddress, json, readJson } from '../_lib/http.js';
import { publishLater } from '../_lib/leaderboard.js';
import { saveRun } from '../_lib/save.js';
import { verifyRunToken } from '../_lib/token.js';

/**
 * POST { token, score, player } -> { badges }.
 * Checks that the score is possible in the time since the run started, then saves it on Sui for the player.
 * The page sends this the moment a run ends and may be closed right after: the save carries on without it.
 *
 * 400 means the run can never be saved. After any other error the page keeps it and tries again.
 */
export async function POST(request: Request) {
	const e = env();
	if (!e.runSecret || !e.signerSecret || !e.arcadeId || !e.packageId) return fail(503, 'Score saving is not configured on this server.');
	const body = await readJson<{ token: string; score: number; player?: string }>(request);
	const claims = typeof body.token === 'string' ? verifyRunToken(e.runSecret, body.token) : null;
	if (!claims) return fail(400, 'This run could not be verified. Start a new run.');
	const player = body.player ?? claims.p;
	if (!isSuiAddress(player)) return fail(400, 'Invalid player address.');
	const score = body.score;
	if (typeof score !== 'number' || !Number.isSafeInteger(score) || score < 0) return fail(400, 'Invalid score.');

	// a run can arrive days late, from a device that was offline, but waiting never allows more than an hour's worth of points
	const elapsed = Math.min(Date.now() - claims.t, MAX_RUN_MS);
	if (elapsed < MIN_RUN_MS || score > maxPlausibleScore(claims.g, elapsed)) {
		// a slow start makes a fair run look too short at first, so this is only final once the hour is up
		return fail(elapsed < MAX_RUN_MS ? 422 : 400, 'That score is not possible in the time played.');
	}

	try {
		const badges = await saveRun({ player, game: GAME_ID[claims.g], score, nonce: claims.n });
		afterResponse(publishLater());
		return json({ badges });
	} catch (err) {
		console.error('Could not save a run', err);
		return fail(502, 'Could not save this run.');
	}
}
