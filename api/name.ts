import { parseSerializedSignature } from '@mysten/sui/cryptography';
import { tidyName } from '../shared/names.js';
import { env } from './_lib/env.js';
import { fail, isSuiAddress, json, readJson } from './_lib/http.js';
import { NameError, giveName, offerName } from './_lib/names.js';

/**
 * Gives a signed in player a name such as ossy@lofiarcade, in two steps that the page takes by itself:
 * POST { player, name } -> { bytes, token }: the name is free, and `bytes` is what the player's account signs.
 * POST { token, signature } -> { name }: the name is theirs.
 */
export async function POST(request: Request) {
	const e = env();
	if (!e.runSecret || !e.signerSecret) return fail(503, 'Names are not configured on this server.');
	const body = await readJson<{ player: string; name: string; token: string; signature: string }>(request);
	try {
		if (typeof body.token === 'string' && typeof body.signature === 'string') {
			if (!isGoogleSignIn(body.signature)) return fail(400, 'Sign in with Google to pick a name.');
			return json({ name: await giveName(body.token, body.signature) });
		}
		if (!isSuiAddress(body.player)) return fail(400, 'Invalid player address.');
		return json(await offerName(body.player.toLowerCase(), typeof body.name === 'string' ? tidyName(body.name) : ''));
	} catch (err) {
		if (err instanceof NameError) return fail(err.status, err.message);
		console.error('Could not give a name', err);
		return fail(502, 'That did not work. Try again in a moment.');
	}
}

/** Anyone can make as many plain accounts as they like, and every name costs the arcade a little. */
function isGoogleSignIn(signature: string) {
	try {
		return parseSerializedSignature(signature).signatureScheme === 'ZkLogin';
	} catch {
		return false;
	}
}
