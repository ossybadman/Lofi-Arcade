import { GAME_KEYS, type GameKey } from '../../shared/games.js';
import { env } from '../_lib/env.js';
import { fail, isSuiAddress, json, readJson } from '../_lib/http.js';
import { issueRunToken } from '../_lib/token.js';

/** POST { game, player } -> { token }. Called when a connected player starts a run. */
export async function POST(request: Request) {
	const { runSecret } = env();
	if (!runSecret) return fail(503, 'Score saving is not configured on this server.');
	const body = await readJson<{ game: GameKey; player: string }>(request);
	if (!body.game || !GAME_KEYS.includes(body.game)) return fail(400, 'Unknown game.');
	if (!isSuiAddress(body.player)) return fail(400, 'Invalid player address.');
	return json({ token: issueRunToken(runSecret, body.game, body.player.toLowerCase()) });
}
