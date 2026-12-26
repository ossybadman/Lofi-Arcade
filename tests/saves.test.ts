import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { saveRun, sendUnsaved, type FinishedRun } from '../src/lib/saves.js';

const run = (at: number): FinishedRun => ({ game: 'hop', score: 3, player: '0x1', at, token: `run ${at}` });
const runs = (n: number) => Array.from({ length: n }, (_, i) => run(i + 1));

/** A page with runs that are still waiting to be saved, and a server that turns down the ones in `refused`. */
function page(waiting: FinishedRun[], refused: string[] = []) {
	const data = new Map([['lofi-unsaved', JSON.stringify(waiting)]]);
	const storage = {
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => void data.set(k, v),
		removeItem: (k: string) => void data.delete(k),
	};
	Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
	const seen = { sent: [] as string[], atOnce: 0, left: () => (JSON.parse(data.get('lofi-unsaved') ?? '[]') as FinishedRun[]).map((r) => r.token) };
	let open = 0;
	mock.method(globalThis, 'fetch', async (_: string, init: RequestInit) => {
		const { token } = JSON.parse(String(init.body)) as { token: string };
		seen.sent.push(token);
		seen.atOnce = Math.max(seen.atOnce, ++open);
		await new Promise((r) => setImmediate(r));
		open--;
		return refused.includes(token) ? Response.json({ error: 'Could not save this run.' }, { status: 502 }) : Response.json({ badges: [] });
	});
	return seen;
}

test('waiting runs go out one at a time, so the page and its pictures never have to queue behind them', async (t) => {
	t.after(() => mock.restoreAll());
	const seen = page(runs(10));
	assert.equal(await sendUnsaved(), true);
	assert.equal(seen.atOnce, 1);
	assert.deepEqual(seen.sent, runs(10).map((r) => r.token));
	assert.deepEqual(seen.left(), []);
});

test('asking again while they are going out does not send a run twice', async (t) => {
	t.after(() => mock.restoreAll());
	const seen = page(runs(5));
	assert.deepEqual(await Promise.all([sendUnsaved(), sendUnsaved()]), [true, true]);
	assert.equal(seen.atOnce, 1);
	assert.equal(seen.sent.length, 5);
});

test('a run that just ended does not wait for the older ones, and they follow one at a time', async (t) => {
	t.after(() => mock.restoreAll());
	const seen = page(runs(5));
	assert.deepEqual(await saveRun(run(99)), []);
	assert.equal(seen.sent[0], 'run 99');
	await sendUnsaved();
	assert.equal(seen.atOnce, 1);
	assert.equal(seen.sent.length, 6);
	assert.deepEqual(seen.left(), []);
});

test('a run that cannot be saved is kept, and the ones behind it still go out', async (t) => {
	t.after(() => mock.restoreAll());
	const seen = page(runs(4), ['run 2']);
	mock.method(console, 'error', () => undefined);
	mock.method(globalThis, 'setTimeout', (then: () => void) => setImmediate(then));
	assert.equal(await sendUnsaved(), true);
	assert.deepEqual(seen.left(), ['run 2']);
});
