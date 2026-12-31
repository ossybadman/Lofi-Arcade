import { SuinsClient, SuinsTransaction } from '@mysten/suins';
import { Transaction } from '@mysten/sui/transactions';
import { GAME_ID, type GameKey } from '../../shared/games.js';
import { domainOf } from '../../shared/names.js';
import { demoSigner } from './demo.js';
import { env } from './env.js';
import { publishLeaderboard } from './leaderboard.js';
import { saveRun } from './save.js';
import { arcadeSigner, suiClient } from './sui.js';

const OPERATOR = '0xd61929fe4ad0901c957b586d2eefdb0fa17b218179ef1d34af914c44c23e806e';
const DEMO_NAME = 'demo';
const GOLD: GameKey[] = ['runner', 'stack', 'hop', 'slide', 'glide'];
/** Gold badge scores. A first gold run also mints bronze and silver, and every outfit that comes with them. */
const GOLD_SCORE: Record<GameKey, number> = { runner: 5000, stack: 120, hop: 100, slide: 500, glide: 2500 };

/** The arcade signer must still be the operator. Anything else stops the demo setup. */
async function assertOperator() {
	const signer = arcadeSigner().toSuiAddress();
	if (signer !== OPERATOR) throw new Error('The arcade signer is not the operator.');
	const { object } = await suiClient().getObject({ objectId: env().arcadeId, include: { json: true } });
	const operator = String((object.json as { operator?: string } | null)?.operator ?? '');
	if (operator !== OPERATOR) throw new Error('The Arcade operator is not the expected address.');
}

async function ownedBadges(owner: string) {
	const type = `${env().originalPackageId}::arcade::Badge`;
	const page = (cursor: string | null) => suiClient().listOwnedObjects({ owner, type, include: { json: true }, cursor });
	let { objects, hasNextPage, cursor } = await page(null);
	const held = [...objects];
	while (hasNextPage) {
		({ objects, hasNextPage, cursor } = await page(cursor));
		held.push(...objects);
	}
	return held;
}

function goldHeld(objects: { json?: Record<string, unknown> | null }[], game: number) {
	return objects.some((object) => String(object.json?.image_url).includes('/badges/') && Number(object.json?.game) === game && Number(object.json?.tier) === 2);
}

/**
 * One setup step for the demo account. Scores go only to the demo address, and only up to the gold badge.
 * A step that is already done does nothing.
 */
export async function prepareDemo(step: string) {
	await assertOperator();
	const player = demoSigner().toSuiAddress();
	if (GOLD.includes(step as GameKey)) {
		const game = step as GameKey;
		const held = await ownedBadges(player);
		if (!goldHeld(held, GAME_ID[game])) {
			const nonce = BigInt(`0x${Buffer.from(crypto.getRandomValues(new Uint8Array(8))).toString('hex')}`).toString();
			await saveRun({ player, game: GAME_ID[game], score: GOLD_SCORE[game], nonce });
		}
		return { player, step, badges: (await ownedBadges(player)).length };
	}
	if (step === 'name') {
		await giveDemoName(player);
		await publishLeaderboard().catch((err) => console.error('Demo name set, leaderboard not updated', err));
		return { player, step, name: `${DEMO_NAME}@playlofi`, badges: (await ownedBadges(player)).length };
	}
	throw new Error('Unknown demo step.');
}

async function giveDemoName(player: string) {
	const client = suiClient();
	const current = (await client.defaultNameServiceName({ address: player })).data.name;
	if (current === domainOf(DEMO_NAME)) return;

	const taken = (await client.resolveNameServiceAddress({ name: domainOf(DEMO_NAME) })).address;
	if (taken && taken !== player) throw new Error('demo.playlofi.sui belongs to someone else.');

	const kit = new SuinsClient({ client, network: env().network });
	if (!taken) {
		const record = await kit.getNameRecord('playlofi.sui');
		if (!record?.nftId) throw new Error('The arcade does not have playlofi.sui.');
		const tx = new Transaction();
		new SuinsTransaction(kit, tx).createLeafSubName({ parentNft: record.nftId, name: domainOf(DEMO_NAME), targetAddress: player });
		const sent = await client.signAndExecuteTransaction({ transaction: tx, signer: arcadeSigner() });
		if (sent.FailedTransaction) throw new Error(sent.FailedTransaction.status.error?.message ?? 'Could not make the demo name.');
		await client.waitForTransaction({ digest: sent.Transaction.digest });
	}

	const [{ systemState }, { chainIdentifier }, { object }] = await Promise.all([
		client.getCurrentSystemState(),
		client.getChainIdentifier(),
		client.getObject({ objectId: kit.config.suins }),
	]);
	if (object.owner.$kind !== 'Shared') throw new Error('SuiNS is not where the kit says it is.');
	const tx = new Transaction();
	tx.sharedObjectRef({ objectId: kit.config.suins, initialSharedVersion: object.owner.Shared.initialSharedVersion, mutable: true });
	new SuinsTransaction(kit, tx).setDefault(domainOf(DEMO_NAME));
	tx.setSender(player);
	tx.setGasOwner(arcadeSigner().toSuiAddress());
	tx.setGasPayment([]);
	tx.setGasPrice(systemState.referenceGasPrice);
	tx.setGasBudget(20_000_000);
	tx.setExpiration({
		ValidDuring: {
			minEpoch: systemState.epoch,
			maxEpoch: String(BigInt(systemState.epoch) + 1n),
			minTimestamp: null,
			maxTimestamp: null,
			chain: chainIdentifier,
			nonce: Math.floor(Math.random() * 2 ** 32),
		},
	});
	const bytes = await tx.build();
	const demo = await demoSigner().signTransaction(bytes);
	const arcade = await arcadeSigner().signTransaction(bytes);
	const sent = await client.executeTransaction({ transaction: bytes, signatures: [demo.signature, arcade.signature] });
	if (sent.FailedTransaction) throw new Error(sent.FailedTransaction.status.error?.message ?? 'Could not set the demo name.');
	await client.waitForTransaction({ digest: sent.Transaction.digest });
}
