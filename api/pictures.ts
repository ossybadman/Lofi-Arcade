import { parseSerializedSignature } from '@mysten/sui/cryptography';
import { env } from './_lib/env.js';
import { fail, isSuiAddress, json, readJson } from './_lib/http.js';
import { PictureError, finishRefresh, offerRefresh } from './_lib/pictures.js';

/**
 * Moves a signed-in player's badge and clothing pictures onto the current site, in two steps the page takes by itself:
 * POST { player } -> { bytes, token } or { done: true }
 * POST { token, signature } -> { ok: true }
 */
export async function POST(request: Request) {
	const e = env();
	if (!e.runSecret || !e.signerSecret || !e.packageId || !e.arcadeId) return fail(503, 'Pictures are not configured on this server.');
	const body = await readJson<{ player: string; token: string; signature: string }>(request);
	try {
		if (typeof body.token === 'string' && typeof body.signature === 'string') {
			if (!isGoogleSignIn(body.signature)) return fail(400, 'Sign in with Google to move the pictures.');
			await finishRefresh(body.token, body.signature);
			return json({ ok: true });
		}
		if (!isSuiAddress(body.player)) return fail(400, 'Invalid player address.');
		return json(await offerRefresh(body.player.toLowerCase()));
	} catch (err) {
		if (err instanceof PictureError) return fail(err.status, err.message);
		console.error('Could not move the pictures', err);
		return fail(502, 'That did not work. Try again in a moment.');
	}
}

/** Anyone can make as many plain accounts as they like, and every refresh costs the arcade a little. */
function isGoogleSignIn(signature: string) {
	try {
		return parseSerializedSignature(signature).signatureScheme === 'ZkLogin';
	} catch {
		return false;
	}
}
