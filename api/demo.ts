import { demoReady, demoSigner, demoTokenMatches } from './_lib/demo.js';
import { prepareDemo } from './_lib/demo-account.js';
import { fail, json, readJson } from './_lib/http.js';

/**
 * POST { token } -> { address }.
 * The secret link opens the demo account. The token is checked here, and the demo key never leaves the server.
 * POST { token, step } finishes one setup step for that same account: a gold score, or the name.
 */
export async function POST(request: Request) {
	if (!demoReady()) return fail(404, 'Not found.');
	const body = await readJson<{ token: string; step: string }>(request);
	if (typeof body.token !== 'string' || !demoTokenMatches(body.token)) return fail(404, 'Not found.');
	if (typeof body.step === 'string') {
		try {
			return json(await prepareDemo(body.step));
		} catch (err) {
			console.error('Demo setup stopped', err);
			return fail(502, 'Demo setup stopped.');
		}
	}
	return json({ address: demoSigner().toSuiAddress() });
}
