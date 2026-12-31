import { demoReady, demoSigner, demoTokenMatches } from './_lib/demo.js';
import { fail, json, readJson } from './_lib/http.js';

/**
 * POST { token } -> { address }.
 * The secret link opens the demo account. The token is checked here, and the demo key never leaves the server.
 */
export async function POST(request: Request) {
	if (!demoReady()) return fail(404, 'Not found.');
	const body = await readJson<{ token: string }>(request);
	if (typeof body.token !== 'string' || !demoTokenMatches(body.token)) return fail(404, 'Not found.');
	return json({ address: demoSigner().toSuiAddress() });
}
