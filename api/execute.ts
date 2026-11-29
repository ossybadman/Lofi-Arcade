import { EnokiClient } from '@mysten/enoki/client';
import { env } from './_lib/env.js';
import { fail, json, readJson } from './_lib/http.js';

/** POST { digest, signature } -> { digest }. Executes a sponsored transaction the player signed. */
export async function POST(request: Request) {
	const e = env();
	if (!e.enokiPrivateKey) return fail(501, 'Sponsored transactions are not set up.');
	const body = await readJson<{ digest: string; signature: string }>(request);
	if (typeof body.digest !== 'string' || typeof body.signature !== 'string') return fail(400, 'Missing digest or signature.');
	try {
		const enoki = new EnokiClient({ apiKey: e.enokiPrivateKey });
		const res = await enoki.executeSponsoredTransaction({ digest: body.digest, signature: body.signature });
		return json({ digest: res.digest });
	} catch (err) {
		return fail(502, `Could not execute the transaction: ${err instanceof Error ? err.message : String(err)}`);
	}
}
