import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Ed25519PublicKey } from '@mysten/sui/keypairs/ed25519';
import { fromBase64, toHex } from '@mysten/sui/utils';
import { applyEvents, readScoreEvents, type EventPage } from '../shared/build-snapshot.js';
import { GAME_KEYS, maxPlausibleScore } from '../shared/games.js';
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
		{ player: PLAYER, game: 9, score: 1, timestampMs: LEADERBOARD_START_MS + 4 },
	]);
	assert.equal(s.games.hop.topScore, 40);
	assert.equal(s.games.slide.topScore, 22);
	assert.equal(s.games.glide.topScore, 900);
	assert.equal(s.games.runner.plays, 0);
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

test('API: start and finish a run, then verify the signed ticket', async () => {
	const signer = new Ed25519Keypair();
	process.env.RUN_TOKEN_SECRET = 'test-run-secret';
	process.env.ARCADE_SIGNER_SECRET = signer.getSecretKey();
	process.env.ARCADE_ID = ARCADE;
	process.env.PACKAGE_ID = '0x' + 'cd'.repeat(32);
	const { POST: start } = await import('../api/run/start.js');
	const { POST: finish } = await import('../api/run/finish.js');
	const post = (body: unknown) => new Request('http://x', { method: 'POST', body: JSON.stringify(body) });

	const bad = await start(post({ game: 'pong', player: PLAYER }));
	assert.equal(bad.status, 400);

	const r1 = await start(post({ game: 'stack', player: PLAYER }));
	assert.equal(r1.status, 200);
	const { token } = (await r1.json()) as { token: string };

	// too soon after starting
	assert.equal((await finish(post({ token, score: 1 }))).status, 400);

	// pretend the run started 20 seconds ago
	const claims = verifyRunToken('test-run-secret', token)!;
	const old = issueRunToken('test-run-secret', 'stack', PLAYER, Date.now() - 20_000);
	assert.equal((await finish(post({ token: old, score: 100_000 }))).status, 422);
	const ok = await finish(post({ token: old, score: 50 }));
	assert.equal(ok.status, 200);
	const { ticket } = (await ok.json()) as { ticket: { game: number; score: number; nonce: string; expiresMs: number; signature: string } };
	assert.equal(ticket.game, 1);
	assert.equal(ticket.score, 50);
	assert.ok(ticket.expiresMs > Date.now());
	const msg = ticketMessage({ arcade: ARCADE, player: PLAYER, game: 1, score: 50, nonce: ticket.nonce, expiresMs: ticket.expiresMs });
	const pk = new Ed25519PublicKey(signer.getPublicKey().toRawBytes());
	assert.equal(await pk.verify(msg, fromBase64(ticket.signature)), true);
	assert.ok(claims.n.length > 0);
});
