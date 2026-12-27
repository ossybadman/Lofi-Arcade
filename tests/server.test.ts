import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { bcs } from '@mysten/sui/bcs';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import type { Transaction } from '@mysten/sui/transactions';
import { fromBase64, toHex } from '@mysten/sui/utils';
import { applyEvents, readScoreEvents, type EventPage } from '../shared/build-snapshot.js';
import { GAME_KEYS, MAX_RUN_MS, maxPlausibleScore, type GameKey } from '../shared/games.js';
import { LEADERBOARD_START_MS, emptySnapshot } from '../shared/snapshot.js';
import { ticketMessage } from '../shared/ticket.js';
import { issueRunToken, verifyRunToken } from '../api/_lib/token.js';

const ARCADE = '0x' + 'ab'.repeat(32);
const PLAYER = '0x' + '11'.repeat(32);

test('ticket bytes match the Move test vector', async () => {
	const kp = Ed25519Keypair.fromSecretKey(new Uint8Array(32).fill(7));
	const msg = ticketMessage({ arcade: '0x1234', player: '0xa11ce', game: 1, score: 42, nonce: 7n, expiresMs: 99 });
	assert.equal(
		toHex(msg),
		'4c4f46495f4152434144455f53434f52455f5631000000000000000000000000000000000000000000000000000000000000123400000000000000000000000000000000000000000000000000000000000a11ce012a0000000000000007000000000000006300000000000000',
	);
	const sig = await kp.sign(msg);
	assert.equal(await kp.getPublicKey().verify(msg, sig), true);
});

test('run tokens verify and reject tampering', () => {
	const token = issueRunToken('secret', 'runner', PLAYER, 1000);
	const claims = verifyRunToken('secret', token);
	assert.ok(claims);
	assert.equal(claims.g, 'runner');
	assert.equal(claims.p, PLAYER);
	assert.equal(claims.t, 1000);
	assert.match(claims.n, /^\d+$/);
	assert.ok(BigInt(claims.n) < 2n ** 63n);
	assert.equal(verifyRunToken('other-secret', token), null);
	const [body, sig] = token.split('.');
	const forged = Buffer.from(JSON.stringify({ ...claims, t: 0 })).toString('base64url');
	assert.equal(verifyRunToken('secret', `${forged}.${sig}`), null);
	assert.equal(verifyRunToken('secret', body), null);
});

test('run tokens verify for every game', () => {
	for (const game of GAME_KEYS) {
		assert.equal(verifyRunToken('secret', issueRunToken('secret', game, PLAYER, 1000))?.g, game);
	}
});

test('plausibility caps scale with time', () => {
	assert.ok(maxPlausibleScore('runner', 60_000) >= 10_000);
	assert.ok(maxPlausibleScore('runner', 2_000) < 1_000);
	assert.ok(maxPlausibleScore('stack', 30_000) >= 300);
	assert.ok(maxPlausibleScore('stack', 2_000) < 60);
	assert.ok(maxPlausibleScore('hop', 60_000) >= 1_000);
	assert.ok(maxPlausibleScore('hop', 2_000) < 60);
	// Slippery Slope has no clock any more: the run lasts as long as the move budget
	assert.ok(maxPlausibleScore('slide', 200_000) > maxPlausibleScore('slide', 95_000));
	assert.ok(maxPlausibleScore('slide', 90_000) >= 300);
	assert.ok(maxPlausibleScore('slide', 2_000) < 60);
	assert.ok(maxPlausibleScore('glide', 60_000) >= 2_500);
	assert.ok(maxPlausibleScore('glide', 2_000) < 200);
});

test('every new game has a snapshot slot and maps from its on-chain id', () => {
	const s = applyEvents(emptySnapshot('testnet', '0xpkg', ARCADE), [
		{ player: PLAYER, game: 2, score: 40, timestampMs: LEADERBOARD_START_MS + 1 },
		{ player: PLAYER, game: 3, score: 22, timestampMs: LEADERBOARD_START_MS + 2 },
		{ player: PLAYER, game: 4, score: 900, timestampMs: LEADERBOARD_START_MS + 3 },
		{ player: PLAYER, game: 5, score: 1, timestampMs: LEADERBOARD_START_MS + 4 },
	]);
	assert.equal(s.games.hop.topScore, 40);
	assert.equal(s.games.slide.topScore, 22);
	assert.equal(s.games.glide.topScore, 900);
	assert.equal(s.games.runner.plays, 0);
	assert.deepEqual(Object.keys(s.games), GAME_KEYS, 'a game that is not there gets no place');
});

test('snapshot merges bests, counts and ranks', () => {
	const base = emptySnapshot('testnet', '0xpkg', ARCADE);
	const a = '0x' + 'aa'.repeat(32);
	const b = '0x' + 'bb'.repeat(32);
	const day = Date.UTC(2026, 11, 29);
	const s1 = applyEvents(base, [
		{ player: a, game: 0, score: 300, timestampMs: day },
		{ player: a, game: 0, score: 200, timestampMs: day + 1 },
		{ player: b, game: 0, score: 900, timestampMs: day + 2 },
		{ player: b, game: 1, score: 12, timestampMs: day + 3 },
	]);
	assert.equal(s1.games.runner.plays, 3);
	assert.equal(s1.games.runner.players, 2);
	assert.equal(s1.games.runner.topScore, 900);
	assert.deepEqual(s1.games.runner.top.map((r) => [r.player, r.score]), [[b, 900], [a, 300]]);
	assert.equal(s1.games.stack.players, 1);
	assert.equal(s1.games.runner.playsByDay['2026-12-29'], 3);
	assert.equal(s1.eventsProcessed, 4);
	// the base snapshot is not mutated, and a later batch builds on the earlier one
	assert.equal(base.games.runner.plays, 0);
	const s2 = applyEvents(s1, [{ player: a, game: 0, score: 1000, timestampMs: day + 10 }]);
	assert.deepEqual(s2.games.runner.top[0], { player: a, score: 1000, at: day + 10 });
	assert.equal(s2.games.runner.players, 2);
	assert.equal(s2.games.runner.plays, 4);
});

test('scores from before the leaderboard started are left out', () => {
	const s = applyEvents(emptySnapshot('testnet', '0xpkg', ARCADE), [
		{ player: PLAYER, game: 0, score: 9000, timestampMs: LEADERBOARD_START_MS - 1 },
		{ player: PLAYER, game: 0, score: 50, timestampMs: LEADERBOARD_START_MS },
	]);
	assert.equal(s.games.runner.plays, 1);
	assert.equal(s.games.runner.topScore, 50);
});

test('reading scores recovers when the saved place is older than the node keeps', async () => {
	const event = { json: { player: PLAYER, game: 0, score: '70', timestamp_ms: String(LEADERBOARD_START_MS) } };
	const asked: (string | null)[] = [];
	const tooOld = Object.assign(new Error('too old'), { code: 'OUT_OF_RANGE' });
	const list = async (after: string | null): Promise<EventPage> => {
		asked.push(after);
		if (after === 'old') throw tooOld;
		return after ? { events: [], hasNextPage: false, endCursor: null } : { events: [event], hasNextPage: true, endCursor: 'c1' };
	};
	const r = await readScoreEvents(list, 'old', 10);
	assert.deepEqual(asked, ['old', null, 'c1']);
	assert.equal(r.events.length, 1);
	assert.equal(r.events[0].score, 70);
	assert.equal(r.cursor, 'c1');
	// any other error still stops the run
	await assert.rejects(readScoreEvents(async () => { throw new Error('down'); }, 'old', 10), /down/);
});

// the server keeps its signing key once loaded, so the API tests share one
const signer = new Ed25519Keypair();
/** The API with a stand in for the Sui node. `sent` fills with what the arcade sends to it. */
async function api(node: { fails?: boolean; used?: boolean } = {}) {
	process.env.RUN_TOKEN_SECRET = 'test-run-secret';
	process.env.ARCADE_SIGNER_SECRET = signer.getSecretKey();
	process.env.ARCADE_ID = ARCADE;
	process.env.PACKAGE_ID = '0x' + 'cd'.repeat(32);
	delete process.env.ENOKI_PRIVATE_KEY;
	const { POST: start } = await import('../api/run/start.js');
	const { POST: finish } = await import('../api/run/finish.js');
	const { suiClient } = await import('../api/_lib/sui.js');
	const sent: { target: string; player: string; score: number; nonce: string; expiresMs: number; signature: Uint8Array }[] = [];
	Object.assign(suiClient(), {
		signAndExecuteTransaction: async ({ transaction }: { transaction: Transaction }) => {
			if (node.fails) throw new Error('down');
			const { commands, inputs } = transaction.getData();
			assert.equal(commands.length, 1);
			const call = commands[0].MoveCall!;
			const pure = (i: number) => fromBase64(inputs[i].Pure!.bytes);
			sent.push({
				target: `${call.package}::${call.module}::${call.function}`,
				player: bcs.Address.parse(pure(1)),
				score: Number(bcs.u64().parse(pure(2))),
				nonce: bcs.u64().parse(pure(3)),
				expiresMs: Number(bcs.u64().parse(pure(4))),
				signature: Uint8Array.from(bcs.vector(bcs.u8()).parse(pure(5))),
			});
			return { Transaction: { digest: 'digest' } };
		},
		waitForTransaction: async () => ({
			Transaction: {
				status: { success: true },
				events: [
					{ eventType: '0x1::arcade::ScoreSubmitted', json: { game: 1, score: '50' } },
					{ eventType: '0x1::arcade::BadgeMinted', json: { game: 1, tier: 0 } },
					// what the badge brings to wear is no badge
					{ eventType: '0x1::arcade::ItemMinted', json: { name: 'Beanie', game: 1, tier: 0 } },
				],
			},
		}),
		getObject: async () => ({ object: { json: { used_tickets: { id: '0x5' } } } }),
		getDynamicField: async () => {
			if (!node.used) throw new Error('not found');
			return {};
		},
	});
	return { start, finish, sent };
}
const post = (body: unknown) => new Request('http://x', { method: 'POST', body: JSON.stringify(body) });
/** After each save the server looks at the leaderboard again half a minute later. The tests do not wait for that. */
const noWaiting = (t: TestContext) => t.mock.timers.enable({ apis: ['setTimeout'] });

test('API: a finished run is saved for its player in one request', async (t) => {
	noWaiting(t);
	const { start, finish, sent } = await api();

	assert.equal((await start(post({ game: 'pong', player: PLAYER }))).status, 400);
	const r1 = await start(post({ game: 'stack', player: PLAYER }));
	assert.equal(r1.status, 200);
	const { token } = (await r1.json()) as { token: string };
	// right after the start a run looks too short, and the page may ask again a little later
	assert.equal((await finish(post({ token, score: 1 }))).status, 422);

	// pretend the run started 20 seconds ago
	const old = issueRunToken('test-run-secret', 'stack', PLAYER, Date.now() - 20_000);
	assert.equal((await finish(post({ token: old, score: 100_000 }))).status, 422);
	assert.equal(sent.length, 0);

	const ok = await finish(post({ token: old, score: 50, player: PLAYER }));
	assert.equal(ok.status, 200);
	assert.deepEqual(await ok.json(), { badges: [{ game: 1, tier: 0 }] });
	assert.equal(sent.length, 1);
	const [run] = sent;
	assert.equal(run.target, '0x' + 'cd'.repeat(32) + '::arcade::save_snowball_stack');
	assert.deepEqual([run.player, run.score], [PLAYER, 50]);
	assert.equal(run.nonce, verifyRunToken('test-run-secret', old)!.n);
	// the signature holds for this player only
	const signed = (player: string) => signer.getPublicKey().verify(ticketMessage({ arcade: ARCADE, ...run, game: 1, player }), run.signature);
	assert.equal(await signed(PLAYER), true);
	assert.equal(await signed('0x' + '22'.repeat(32)), false);
});

test('a leaderboard made before a game was there takes in its first scores', () => {
	const before = emptySnapshot('testnet', '0xpkg', ARCADE);
	delete (before.games as Partial<typeof before.games>).glide;
	const after = applyEvents(before, [{ player: PLAYER, game: 4, score: 88, timestampMs: LEADERBOARD_START_MS + 1 }]);
	assert.deepEqual(after.games.glide.top, [{ player: PLAYER, score: 88, at: LEADERBOARD_START_MS + 1 }]);
});

test('API: each game saves with the function that carries its name, so an explorer shows the game', async (t) => {
	noWaiting(t);
	const { finish, sent } = await api();
	const names = { runner: 'save_avalanche_run', slide: 'save_slippery_slope', stack: 'save_snowball_stack', glide: 'save_blizzard_glide', hop: 'save_iceberg_hop' };
	assert.deepEqual(Object.keys(names).sort(), [...GAME_KEYS].sort());
	for (const [game, name] of Object.entries(names)) {
		const token = issueRunToken('test-run-secret', game as GameKey, PLAYER, Date.now() - 20_000);
		assert.equal((await finish(post({ token, score: 5 }))).status, 200);
		assert.equal(sent.at(-1)!.target.split('::')[2], name);
	}
});

test('API: a run that started as a guest is saved for the player who signs in', async (t) => {
	noWaiting(t);
	const { start, finish, sent } = await api();

	const r = await start(post({ game: 'hop' }));
	assert.equal(r.status, 200);
	const { token } = (await r.json()) as { token: string };
	assert.equal(verifyRunToken('test-run-secret', token)?.p, undefined);
	assert.equal((await start(post({ game: 'hop', player: 'nobody' }))).status, 400);

	// nobody has signed in yet, so there is no one to save it for
	const old = issueRunToken('test-run-secret', 'hop', undefined, Date.now() - 20_000);
	assert.equal((await finish(post({ token: old, score: 30 }))).status, 400);
	assert.equal((await finish(post({ token: old, score: 30, player: 'nobody' }))).status, 400);

	assert.equal((await finish(post({ token: old, score: 30, player: PLAYER }))).status, 200);
	assert.equal(sent[0].player, PLAYER);
	// sent again, it keeps its number, so the contract can only ever save it once
	await finish(post({ token: old, score: 30, player: PLAYER }));
	assert.equal(sent[1].nonce, sent[0].nonce);
});

test('API: a run that arrives days late still saves, but the wait earns it nothing', async (t) => {
	noWaiting(t);
	const { finish, sent } = await api();
	const old = issueRunToken('test-run-secret', 'hop', PLAYER, Date.now() - 3 * 24 * 60 * 60 * 1000);
	assert.equal((await finish(post({ token: old, score: 55 }))).status, 200);
	assert.equal(sent[0].score, 55);
	// more than an hour of play could give: this can never be saved
	assert.equal((await finish(post({ token: old, score: maxPlausibleScore('hop', MAX_RUN_MS) + 1 }))).status, 400);
	assert.equal(sent.length, 1);
});

test('API: a save that fails is reported, unless the run is already on Sui', async (t) => {
	noWaiting(t);
	t.mock.method(console, 'error', () => undefined);
	const old = issueRunToken('test-run-secret', 'hop', PLAYER, Date.now() - 20_000);
	const down = await api({ fails: true });
	assert.equal((await down.finish(post({ token: old, score: 30 }))).status, 502);
	const saved = await api({ fails: true, used: true });
	const r = await saved.finish(post({ token: old, score: 30 }));
	assert.equal(r.status, 200);
	assert.deepEqual(await r.json(), { badges: [] });
});
