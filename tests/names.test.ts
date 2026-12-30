import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bcs } from '@mysten/sui/bcs';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, isValidSuiNSName, normalizeSuiNSName, toBase58 } from '@mysten/sui/utils';
import { verifyTransactionSignature } from '@mysten/sui/verify';
import { ARCADE_NAME, domainOf, isName, nameIn, onOldHome, tidyName } from '../shared/names.js';

test('a name is 3 to 15 small letters, numbers or hyphens', () => {
	for (const good of ['ossy', 'yeti99', 'abc', 'snow-yeti', 'a1b2c3d4e5f6g7h']) assert.ok(isName(good), good);
	for (const bad of ['', 'ab', 'a1b2c3d4e5f6g7h8', 'Ossy', 'os sy', 'ossy!', 'öss', '-ossy', 'ossy-', 'os--sy', 'os.sy', 'ossy@x']) assert.ok(!isName(bad), bad);
});

test('what a player types is tidied first', () => {
	assert.equal(tidyName('  Ossy '), 'ossy');
});

test('names are written the SuiNS way', () => {
	assert.equal(domainOf('ossy'), 'ossy.playlofi.sui');
	assert.ok(isValidSuiNSName(domainOf('snow-yeti')));
	assert.equal(normalizeSuiNSName(domainOf('ossy'), 'at'), `ossy@${ARCADE_NAME}`);
	assert.equal(ARCADE_NAME, 'playlofi');
});

test('only names the arcade gave out are shown', () => {
	assert.equal(nameIn('ossy.playlofi.sui'), 'ossy');
	// a name from before the arcade was called Play Lofi is still the player's
	assert.equal(nameIn('ossy.lofiarcade.sui'), 'ossy');
	for (const other of [null, 'ossy.sui', 'playlofi.sui', 'lofiarcade.sui', 'x.ossy.playlofi.sui', 'ossy.notplaylofi.sui']) assert.equal(nameIn(other), null);
	assert.equal(onOldHome('ossy.lofiarcade.sui'), true);
	assert.equal(onOldHome('ossy.playlofi.sui'), false);
});

const SUINS_NFT = '0x' + 'ee'.repeat(32);
const arcade = new Ed25519Keypair();
const player = new Ed25519Keypair();
const PLAYER = player.toSuiAddress();
const OTHER = '0x' + '22'.repeat(32);

/** The names server with a stand in for the Sui node: who holds which name, and what the arcade sends to it. */
async function names(node: { held?: Record<string, string>; known?: string; busy?: number } = {}) {
	process.env.RUN_TOKEN_SECRET = 'test-run-secret';
	process.env.ARCADE_SIGNER_SECRET = arcade.getSecretKey();
	const lib = await import('../api/_lib/names.js');
	const { suiClient } = await import('../api/_lib/sui.js');
	const held = { ...node.held };
	const calls: string[] = [];
	const executed: { sender: string; payer: string; calls: string[]; signers: string[] }[] = [];
	/** Each call of a transaction as its name and the text or address it is given. */
	const read = (tx: Transaction) => {
		const { commands, inputs } = tx.getData();
		return commands.map((c) => {
			const args = c.MoveCall!.arguments.map((a) => inputs[(a as { Input: number }).Input].Pure?.bytes).filter((b) => b !== undefined).map((b) => fromBase64(b!));
			return [c.MoveCall!.function, bcs.string().parse(args[0]), ...(args[1] ? [bcs.Address.parse(args[1])] : [])].join(' ');
		});
	};
	let busy = node.busy ?? 0;
	Object.assign(suiClient(), {
		resolveNameServiceAddress: async ({ name }: { name: string }) => ({ address: held[name] ?? null }),
		defaultNameServiceName: async () => ({ data: { name: node.known ?? null } }),
		getCurrentSystemState: async () => ({ systemState: { epoch: '10', referenceGasPrice: '1000' } }),
		getChainIdentifier: async () => ({ chainIdentifier: toBase58(new Uint8Array(32).fill(9)) }),
		getObject: async () => ({ object: { owner: { $kind: 'Shared', Shared: { initialSharedVersion: '5' } } } }),
		signAndExecuteTransaction: async ({ transaction }: { transaction: Transaction }) => {
			if (busy-- > 0) throw new Error('object version unavailable');
			const made = read(transaction);
			calls.push(...made);
			for (const [what, name, owner] of made.map((m) => m.split(' '))) {
				if (what === 'new_leaf') held[name] = owner;
				else delete held[name];
			}
			return { $kind: 'Transaction', Transaction: { digest: 'd1' } };
		},
		executeTransaction: async ({ transaction, signatures }: { transaction: Uint8Array; signatures: string[] }) => {
			const tx = Transaction.from(transaction);
			const signers = await Promise.all(signatures.map(async (s) => (await verifyTransactionSignature(transaction, s)).toSuiAddress()));
			executed.push({ sender: tx.getData().sender!, payer: tx.getData().gasData.owner!, calls: read(tx), signers });
			return { $kind: 'Transaction', Transaction: { digest: 'd2' } };
		},
		waitForTransaction: async () => ({}),
	});
	suiClient().core.getDynamicField = (async () => ({
		dynamicField: { value: { bcs: NameRecord.serialize({ nft_id: SUINS_NFT, expiration_timestamp_ms: 1, target_address: null, data: [] }).toBytes() } },
	})) as never;
	return { ...lib, calls, executed };
}
const NameRecord = bcs.struct('NameRecord', {
	nft_id: bcs.Address,
	expiration_timestamp_ms: bcs.u64(),
	target_address: bcs.option(bcs.Address),
	data: bcs.vector(bcs.string()),
});
const sign = async (bytes: string, who = player) => (await who.signTransaction(fromBase64(bytes))).signature;

test('a player gets a name with one signature, and the arcade pays', async () => {
	const { offerName, giveName, calls, executed } = await names();
	const offer = await offerName(PLAYER, 'ossy');
	assert.deepEqual(calls, [], 'nothing is made before the player has signed');

	assert.equal(await giveName(offer.token, await sign(offer.bytes)), 'ossy');
	assert.deepEqual(calls, [`new_leaf ossy.playlofi.sui ${PLAYER}`]);
	assert.deepEqual(executed, [
		{ sender: PLAYER, payer: arcade.toSuiAddress(), calls: ['set_reverse_lookup ossy.playlofi.sui'], signers: [PLAYER, arcade.toSuiAddress()] },
	]);
});

test('a new name replaces the old one', async () => {
	const { offerName, giveName, calls } = await names({ held: { 'ossy.playlofi.sui': PLAYER }, known: 'ossy.playlofi.sui' });
	const offer = await offerName(PLAYER, 'yeti99');
	await giveName(offer.token, await sign(offer.bytes));
	assert.deepEqual(calls, ['remove_leaf ossy.playlofi.sui', `new_leaf yeti99.playlofi.sui ${PLAYER}`]);
});

test('a player with a name from before the new brand can keep it or change it', async () => {
	const before = { held: { 'ossy.lofiarcade.sui': PLAYER, 'ossy.playlofi.sui': PLAYER }, known: 'ossy.lofiarcade.sui' };
	const same = await names(before);
	const kept = await same.offerName(PLAYER, 'ossy');
	assert.equal(await same.giveName(kept.token, await sign(kept.bytes)), 'ossy');
	assert.deepEqual(same.calls, []);
	assert.deepEqual(same.executed[0].calls, ['set_reverse_lookup ossy.playlofi.sui']);

	const other = await names(before);
	const offer = await other.offerName(PLAYER, 'yeti99');
	await other.giveName(offer.token, await sign(offer.bytes));
	assert.deepEqual(other.calls, ['remove_leaf ossy.playlofi.sui', `new_leaf yeti99.playlofi.sui ${PLAYER}`]);
});

test('an old name that was never made under the new one is not removed there', async () => {
	const { offerName, giveName, calls } = await names({ held: { 'ossy.lofiarcade.sui': PLAYER }, known: 'ossy.lofiarcade.sui' });
	const offer = await offerName(PLAYER, 'yeti99');
	await giveName(offer.token, await sign(offer.bytes));
	assert.deepEqual(calls, [`new_leaf yeti99.playlofi.sui ${PLAYER}`]);
});

test('a name that was made but never finished goes to the same player', async () => {
	const { offerName, giveName, calls, executed } = await names({ held: { 'ossy.playlofi.sui': PLAYER } });
	const offer = await offerName(PLAYER, 'ossy');
	assert.equal(await giveName(offer.token, await sign(offer.bytes)), 'ossy');
	assert.deepEqual(calls, []);
	assert.equal(executed.length, 1);
});

test('two players saving a name at the same moment both get one', async () => {
	const { offerName, giveName, calls } = await names({ busy: 1 });
	const offer = await offerName(PLAYER, 'ossy');
	assert.equal(await giveName(offer.token, await sign(offer.bytes)), 'ossy');
	assert.deepEqual(calls, [`new_leaf ossy.playlofi.sui ${PLAYER}`]);
});

test('names that are taken, wrong, rude or pass as the arcade are refused', async () => {
	const { offerName, NameError } = await names({ held: { 'taken.playlofi.sui': OTHER } });
	const refused = (name: string, status: number, message: RegExp) =>
		assert.rejects(offerName(PLAYER, name), (e: Error & { status?: number }) => e instanceof NameError && e.status === status && message.test(e.message), name);
	await refused('taken', 409, /taken/);
	await refused('no', 400, /3 to 15/);
	for (const name of ['fuck', 'f-u-c-k', 'sh1t', 'nazi', 'lofi', 'lofi-arcade', 'play-lofi', 'admin1', 'official-lofi']) await refused(name, 400, /another/);
	for (const name of ['class', 'lofi99', 'suits', 'modest']) await offerName(PLAYER, name);
});

test('only the player can take the name they were offered', async () => {
	const { offerName, giveName, calls, executed } = await names();
	const offer = await offerName(PLAYER, 'ossy');
	const signature = await sign(offer.bytes);
	await assert.rejects(giveName(offer.token, await sign(offer.bytes, new Ed25519Keypair())), /sign/i);
	await assert.rejects(giveName(offer.token, 'nonsense'), /sign/i);
	const [body, mac] = offer.token.split('.');
	const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), name: 'other' })).toString('base64url');
	await assert.rejects(giveName(`${forged}.${mac}`, signature), /again/);
	assert.deepEqual([calls, executed], [[], []]);
});

test('API: names are only for players who signed in with Google', async (t) => {
	t.mock.method(console, 'error', () => undefined);
	const { calls } = await names({ held: { 'taken.playlofi.sui': OTHER } });
	const { POST } = await import('../api/name.js');
	const post = async (body: unknown) => {
		const r = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }));
		return { status: r.status, ...((await r.json()) as { error?: string; bytes?: string; token?: string }) };
	};
	assert.equal((await post({ player: 'nobody', name: 'ossy' })).status, 400);
	assert.equal((await post({})).status, 400);
	assert.deepEqual(await post({ player: PLAYER, name: ' Taken ' }), { status: 409, error: 'That name is taken.' });
	const offer = await post({ player: PLAYER, name: ' Ossy ' });
	assert.equal(offer.status, 200);
	// a plain key can sign, but it is not a Google sign in, and anyone can make as many of those as they like
	assert.equal((await post({ token: offer.token, signature: await sign(offer.bytes!) })).status, 400);
	assert.deepEqual(calls, []);
});
