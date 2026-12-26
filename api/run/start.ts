import { GAME_KEYS, type GameKey } from '../../shared/games.js';
import { env } from '../_lib/env.js';
import { fail, isSuiAddress, json, readJson } from '../_lib/http.js';
import { issueRunToken } from '../_lib/token.js';

/** POST { game } -> { token }. Called when any run starts, a guest's too: the score goes to whoever is signed in when it is saved. */
export async function POST(request: Request) {
	const { runSecret } = env();
	if (!runSecret) return fail(503, 'Score saving is not configured on this server.');
	const body = await readJson<{ game: GameKey; player?: string }>(request);
	if (!body.game || !GAME_KEYS.includes(body.game)) return fail(400, 'Unknown game.');
	if (body.player !== undefined && !isSuiAddress(body.player)) return fail(400, 'Invalid player address.');
	return json({ token: issueRunToken(runSecret, body.game, body.player?.toLowerCase()) });
}
