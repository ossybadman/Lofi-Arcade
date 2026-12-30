import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, toBase64 } from '@mysten/sui/utils';
import { isValidTransactionSignature } from '@mysten/sui/verify';
import { env } from './env.js';
import { arcadeSigner, suiClient } from './sui.js';
import { seal, unseal } from './token.js';

/** Something the player can put right. The page shows the message. */
export class PictureError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
	}
}

interface Offer {
	player: string;
	bytes: string;
}

/** Enough for every badge and piece of clothing one player holds. */
const GAS_BUDGET = 80_000_000;
const offerSecret = () => `${env().runSecret}:pictures`;

async function siteNow() {
	const { object } = await suiClient().getObject({ objectId: env().arcadeId, include: { json: true } });
	const url = (object.json as { asset_base_url?: string } | null)?.asset_base_url ?? '';
	if (!url.startsWith('https://')) throw new Error('The arcade has no site for badge pictures.');
	return url.replace(/\/$/, '');
}

/** The live package can move pictures only after the upgrade that adds refresh_image. */
async function canMovePictures() {
	try {
		await suiClient().getMoveFunction({ packageId: env().packageId, moduleName: 'arcade', name: 'refresh_image' });
		return true;
	} catch {
		return false;
	}
}

/** Badges and clothes this player holds whose picture still points at an older site. */
async function staleIds(player: string, site: string) {
	const type = `${env().originalPackageId}::arcade::Badge`;
	const ids: string[] = [];
	const page = (cursor: string | null) => suiClient().listOwnedObjects({ owner: player, type, include: { json: true }, cursor });
	let { objects, hasNextPage, cursor } = await page(null);
	for (;;) {
		for (const object of objects) {
			const url = String((object.json as { image_url?: string } | null)?.image_url ?? '');
			if (url && !url.startsWith(`${site}/`)) ids.push(object.objectId);
		}
		if (!hasNextPage) return ids;
		({ objects, hasNextPage, cursor } = await page(cursor));
	}
}

/**
 * Step one: if any picture is still on an older site, return the transaction that moves them.
 * The arcade pays for it. Nothing changes until the player has signed.
 */
export async function offerRefresh(player: string): Promise<{ bytes: string; token: string } | { done: true }> {
	if (!(await canMovePictures())) return { done: true };
	const site = await siteNow();
	const ids = await staleIds(player, site);
	if (!ids.length) return { done: true };

	const client = suiClient();
	const [{ systemState }, { chainIdentifier }, { objects }] = await Promise.all([
		client.getCurrentSystemState(),
		client.getChainIdentifier(),
		client.getObjects({ objectIds: [...ids, env().arcadeId] }),
	]);
	const arcade = objects[objects.length - 1];
	if (arcade instanceof Error || arcade.owner.$kind !== 'Shared') throw new Error('The arcade is not where the pictures say it is.');
	const tx = new Transaction();
	const siteObject = tx.sharedObjectRef({ objectId: arcade.objectId, initialSharedVersion: arcade.owner.Shared.initialSharedVersion, mutable: false });
	for (let i = 0; i < ids.length; i++) {
		const badge = objects[i];
		if (badge instanceof Error) throw new Error('A picture to move is missing.');
		tx.moveCall({
			target: `${env().packageId}::arcade::refresh_image`,
			arguments: [tx.objectRef({ objectId: badge.objectId, version: badge.version, digest: badge.digest }), siteObject],
		});
	}
	tx.setSender(player);
	tx.setGasOwner(arcadeSigner().toSuiAddress());
	tx.setGasPayment([]);
	tx.setGasPrice(systemState.referenceGasPrice);
	tx.setGasBudget(GAS_BUDGET);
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
	const bytes = toBase64(await tx.build());
	return { bytes, token: seal(offerSecret(), { player, bytes } satisfies Offer) };
}

/** Step two: the player has signed, so the pictures move. */
export async function finishRefresh(token: string, signature: string): Promise<void> {
	const offer = unseal<Offer>(offerSecret(), token);
	if (!offer) throw new PictureError(400, 'Move the pictures again.');
	const bytes = fromBase64(offer.bytes);
	const client = suiClient();
	if (!(await isValidTransactionSignature(bytes, signature, { address: offer.player, client }))) {
		throw new PictureError(400, 'Sign in again to move the pictures.');
	}
	const arcade = await arcadeSigner().signTransaction(bytes);
	const sent = await client.executeTransaction({ transaction: bytes, signatures: [signature, arcade.signature] });
	if (sent.FailedTransaction) throw new Error(sent.FailedTransaction.status.error?.message ?? 'The pictures did not move.');
	await client.waitForTransaction({ digest: sent.Transaction.digest });
}
