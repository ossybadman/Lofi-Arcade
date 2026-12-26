import { env } from './_lib/env.js';
import { fail, json } from './_lib/http.js';
import { publishLeaderboard } from './_lib/leaderboard.js';

/**
 * Publishes the leaderboard to Walrus.
 *
 * GET is used by the daily Vercel cron (which also renews the blob before it expires).
 * POST is called by the site after a player's score is saved.
 */
async function handle(request: Request) {
	const e = env();
	if (!e.packageId || !e.arcadeId || !e.signerSecret) return fail(503, 'Leaderboard publishing is not configured.');
	const isCron = !!e.cronSecret && request.headers.get('authorization') === `Bearer ${e.cronSecret}`;
	if (request.method === 'GET' && !isCron) return fail(401, 'Unauthorized.');
	return json(await publishLeaderboard(isCron));
}

export const GET = handle;
export const POST = handle;
