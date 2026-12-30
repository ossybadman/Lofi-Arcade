import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, toBase58 } from '@mysten/sui/utils';
import { verifyTransactionSignature } from '@mysten/sui/verify';

const arcade = new Ed25519Keypair();
const player = new Ed25519Keypair();
const PLAYER = player.toSuiAddress();
const PACKAGE = '0x' + 'aa'.repeat(32);
const ORIGINAL = '0x' + 'bb'.repeat(32);
const ARCADE = '0x' + 'cc'.repeat(32);
const OLD = '0x' + '11'.repeat(32);
const NEW = '0x' + '22'.repeat(32);

/** The pictures server with a stand in for the Sui node. */
async function pictures(node: { ready?: boolean; held?: { id: string; url: string }[] } = {}) {
	process.env.RUN_TOKEN_SECRET = 'test-run-secret';
	process.env.ARCADE_SIGNER_SECRET = arcade.getSecretKey();
	process.env.PACKAGE_ID = PACKAGE;
	process.env.ORIGINAL_PACKAGE_ID = ORIGINAL;
	process.env.ARCADE_ID = ARCADE;
	const lib = await import('../api/_lib/pictures.js');
	const { suiClient } = await import('../api/_lib/sui.js');
	const executed: { sender: string; payer: string; calls: string[]; signers: string[] }[] = [];
	const digest = toBase58(new Uint8Array(32).fill(7));
	Object.assign(suiClient(), {
		getObjects: async ({ objectIds }: { objectIds: string[] }) => ({
			objects: objectIds.map((objectId) => ({
				objectId,
				version: '1',
				digest,
				owner: objectId === ARCADE ? { $kind: 'Shared', Shared: { initialSharedVersion: '1' } } : { $kind: 'AddressOwner', AddressOwner: PLAYER },
			})),
		}),
		getMoveFunction: async ({ name }: { name: string }) => {
			if (!node.ready || name !== 'refresh_image') throw new Error('not found');
			return { function: { name } };
		},
		getObject: async () => ({ object: { json: { asset_base_url: 'https://playlofi.xyz' } } }),
		listOwnedObjects: async () => ({
			objects: (node.held ?? []).map((it) => ({ objectId: it.id, json: { image_url: it.url } })),
			hasNextPage: false,
			cursor: null,
		}),
		getCurrentSystemState: async () => ({ systemState: { epoch: '10', referenceGasPrice: '1000' } }),
		getChainIdentifier: async () => ({ chainIdentifier: toBase58(new Uint8Array(32).fill(9)) }),
		executeTransaction: async ({ transaction, signatures }: { transaction: Uint8Array; signatures: string[] }) => {
			const tx = Transaction.from(transaction);
			const { commands } = tx.getData();
			const signers = await Promise.all(signatures.map(async (s) => (await verifyTransactionSignature(transaction, s)).toSuiAddress()));
			executed.push({
				sender: tx.getData().sender!,
				payer: tx.getData().gasData.owner!,
				calls: commands.map((c) => c.MoveCall!.function),
				signers,
			});
			return { $kind: 'Transaction', Transaction: { digest: 'd1' } };
		},
		waitForTransaction: async () => ({}),
	});
	return { ...lib, executed };
}

const sign = async (bytes: string, who = player) => (await who.signTransaction(fromBase64(bytes))).signature;

test('pictures stay put until the contract can move them', async () => {
	const { offerRefresh } = await pictures({ ready: false, held: [{ id: OLD, url: 'https://lofi-snow-arcade.vercel.app/badges/runner-silver.png' }] });
	assert.deepEqual(await offerRefresh(PLAYER), { done: true });
});

test('only pictures still on an older site are offered, and the arcade pays', async () => {
	const { offerRefresh, finishRefresh, executed } = await pictures({
		ready: true,
		held: [
			{ id: OLD, url: 'https://lofi-snow-arcade.vercel.app/badges/runner-silver.png' },
			{ id: NEW, url: 'https://playlofi.xyz/items/snow-pants.png' },
		],
	});
	const offer = await offerRefresh(PLAYER);
	assert.ok('bytes' in offer && offer.bytes && offer.token);
	const tx = Transaction.from(fromBase64(offer.bytes));
	assert.equal(tx.getData().commands.length, 1);
	assert.equal(tx.getData().commands[0].MoveCall!.function, 'refresh_image');
	assert.equal(tx.getData().commands[0].MoveCall!.package, PACKAGE);

	await finishRefresh(offer.token, await sign(offer.bytes));
	assert.deepEqual(executed, [
		{ sender: PLAYER, payer: arcade.toSuiAddress(), calls: ['refresh_image'], signers: [PLAYER, arcade.toSuiAddress()] },
	]);
});

test('a player whose pictures already use the site has nothing to sign', async () => {
	const { offerRefresh } = await pictures({ ready: true, held: [{ id: NEW, url: 'https://playlofi.xyz/badges/runner-gold.png' }] });
	assert.deepEqual(await offerRefresh(PLAYER), { done: true });
});

test('only the player can move the pictures they were offered', async () => {
	const { offerRefresh, finishRefresh, executed } = await pictures({
		ready: true,
		held: [{ id: OLD, url: 'https://lofi-snow-arcade.vercel.app/items/snow-pants.png' }],
	});
	const offer = await offerRefresh(PLAYER);
	assert.ok('bytes' in offer && offer.bytes && offer.token);
	await assert.rejects(finishRefresh(offer.token, await sign(offer.bytes, new Ed25519Keypair())), /sign/i);
	await assert.rejects(finishRefresh(offer.token, 'nonsense'), /sign/i);
	assert.deepEqual(executed, []);
});
