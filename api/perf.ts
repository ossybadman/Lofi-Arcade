import { json, readJson } from './_lib/http.js';

/**
 * TEMPORARY: frame rate reports from the ?fps meter, written to the Vercel runtime logs so a
 * phone's smoothness can be read without a cable. Remove together with src/perf-meter.ts.
 * Only numbers and a short device label are logged; nothing that identifies a player.
 */
const NUM_KEYS = ['fps', 'p50', 'p95', 'p99', 'max', 'slowPct', 'frames', 'drawMs', 'drawP95', 'dpr', 'w', 'h', 'cw', 'ch'] as const;

export async function POST(request: Request) {
	const body = await readJson<Record<string, unknown>>(request);
	const out: Record<string, number | string> = {};
	for (const k of NUM_KEYS) {
		const v = Number(body[k]);
		if (Number.isFinite(v)) out[k] = Math.round(v * 10) / 10;
	}
	const str = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[^\w .;:/()-]/g, '').slice(0, n) : '');
	out.game = str(body.game, 12);
	out.device = str(body.device, 60);
	out.session = str(body.session, 8);
	console.log(`[perf] ${JSON.stringify(out)}`);
	return json({ ok: true });
}
