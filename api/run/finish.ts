import { toBase64 } from '@mysten/sui/utils';
import { GAME_ID, MAX_RUN_MS, MIN_RUN_MS, maxPlausibleScore } from '../../shared/games.js';
import { ticketMessage } from '../../shared/ticket.js';
import { env } from '../_lib/env.js';
import { fail, json, readJson } from '../_lib/http.js';
import { arcadeSigner } from '../_lib/sui.js';
import { verifyRunToken } from '../_lib/token.js';

const TICKET_TTL_MS = 10 * 60 * 1000;

/**
 * POST { token, score } -> { ticket }.
 * Checks that the score is possible in the time since the run started, then signs a
 * ticket the player submits to the Sui contract.
 */
export async function POST(request: Request) {
	const e = env();
	if (!e.runSecret || !e.signerSecret || !e.arcadeId) return fail(503, 'Score saving is not configured on this server.');
	const body = await readJson<{ token: string; score: number }>(request);
	const claims = typeof body.token === 'string' ? verifyRunToken(e.runSecret, body.token) : null;
	if (!claims) return fail(400, 'This run could not be verified. Start a new run.');
	const score = body.score;
	if (typeof score !== 'number' || !Number.isSafeInteger(score) || score < 0) return fail(400, 'Invalid score.');

	const now = Date.now();
	const elapsed = now - claims.t;
	if (elapsed > MAX_RUN_MS) return fail(400, 'This run is too old to save. Play a new one.');
	if (elapsed < MIN_RUN_MS) return fail(400, 'That run was too short to save.');
	if (score > maxPlausibleScore(claims.g, elapsed)) return fail(422, 'That score is not possible in the time played.');

	const expiresMs = now + TICKET_TTL_MS;
	const game = GAME_ID[claims.g];
	const msg = ticketMessage({ arcade: e.arcadeId, player: claims.p, game, score, nonce: claims.n, expiresMs });
	const signature = await arcadeSigner().sign(msg);
	return json({ ticket: { game, score, nonce: claims.n, expiresMs, signature: toBase64(signature) } });
}
