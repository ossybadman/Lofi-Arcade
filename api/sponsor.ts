import { EnokiClient } from '@mysten/enoki/client';
import { env } from './_lib/env.js';
import { fail, isSuiAddress, json, readJson } from './_lib/http.js';

/**
 * POST { sender, transactionKindBytes } -> { bytes, digest }.
 * Enoki pays the gas for score submissions, so zkLogin players need no SUI.
 * Only calls to arcade::submit_score are sponsored.
 */
export async function POST(request: Request) {
	const e = env();
	if (!e.enokiPrivateKey || !e.packageId) return fail(501, 'Sponsored transactions are not set up.');
	const body = await readJson<{ sender: string; transactionKindBytes: string }>(request);
	if (!isSuiAddress(body.sender)) return fail(400, 'Invalid sender.');
	if (typeof body.transactionKindBytes !== 'string' || body.transactionKindBytes.length > 20_000) return fail(400, 'Invalid transaction.');
	try {
		const enoki = new EnokiClient({ apiKey: e.enokiPrivateKey });
		const res = await enoki.createSponsoredTransaction({
			network: e.network,
			transactionKindBytes: body.transactionKindBytes,
			sender: body.sender,
			allowedMoveCallTargets: [`${e.packageId}::arcade::submit_score`],
			allowedAddresses: [],
		});
		return json({ bytes: res.bytes, digest: res.digest });
	} catch (err) {
		return fail(502, `Sponsorship failed: ${err instanceof Error ? err.message : String(err)}`);
	}
}
