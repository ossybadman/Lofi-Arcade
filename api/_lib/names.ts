import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, toBase64 } from '@mysten/sui/utils';
import { isValidTransactionSignature } from '@mysten/sui/verify';
import { SuinsClient, SuinsTransaction } from '@mysten/suins';
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';
import { ARCADE_DOMAIN, NAME_RULE, domainOf, isName, nameIn } from '../../shared/names.js';
import { env } from './env.js';
import { arcadeSigner, suiClient } from './sui.js';
import { seal, unseal } from './token.js';

/** Something the player can put right. The page shows the message. */
export class NameError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
	}
}

/** What the server remembers between the two steps, sealed and kept by the page. */
interface Offer {
	player: string;
	name: string;
	/** The transaction the player's account signs. */
	bytes: string;
}

/** Enough for the one small call a player signs. What is not used stays with the arcade. */
const GAS_BUDGET = 20_000_000;

const suins = () => new SuinsClient({ client: suiClient(), network: env().network });
const offerSecret = () => `${env().runSecret}:name`;

/**
 * Step one: check that the player can have the name, and return the transaction that makes it theirs.
 * The arcade pays for it. It only works once giveName has made the name, so nothing exists until the player has signed.
 */
export async function offerName(player: string, name: string): Promise<{ bytes: string; token: string }> {
	if (!isName(name)) throw new NameError(400, NAME_RULE);
	if (!isWelcome(name)) throw new NameError(400, 'Pick another name.');
	await isMade(player, name);

	const client = suiClient();
	const kit = suins();
	const [{ systemState }, { chainIdentifier }, { object }] = await Promise.all([
		client.getCurrentSystemState(),
		client.getChainIdentifier(),
		client.getObject({ objectId: kit.config.suins }),
	]);
	if (object.owner.$kind !== 'Shared') throw new Error('SuiNS is not where the kit says it is.');
	const tx = new Transaction();
	tx.sharedObjectRef({ objectId: kit.config.suins, initialSharedVersion: object.owner.Shared.initialSharedVersion, mutable: true });
	new SuinsTransaction(kit, tx).setDefault(domainOf(name));
	tx.setSender(player);
	// the gas comes straight from the arcade's balance, so players who save a name at once never wait for the same coin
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
	return { bytes, token: seal(offerSecret(), { player, name, bytes } satisfies Offer) };
}

/** Step two: the player has signed, so make the name and set it as theirs. Returns the name. */
export async function giveName(token: string, signature: string): Promise<string> {
	const offer = unseal<Offer>(offerSecret(), token);
	if (!offer) throw new NameError(400, 'Save your name again.');
	const { player, name } = offer;
	const bytes = fromBase64(offer.bytes);
	const client = suiClient();
	if (!(await isValidTransactionSignature(bytes, signature, { address: player, client }))) {
		throw new NameError(400, 'Sign in again to save your name.');
	}

	if (!(await isMade(player, name))) await makeName(player, name);
	const arcade = await arcadeSigner().signTransaction(bytes);
	const sent = await client.executeTransaction({ transaction: bytes, signatures: [signature, arcade.signature] });
	if (sent.FailedTransaction) throw new Error(sent.FailedTransaction.status.error?.message ?? 'The name was made but not set.');
	await client.waitForTransaction({ digest: sent.Transaction.digest });
	return name;
}

/** Whether the player already has the name. Throws when it is someone else's. */
async function isMade(player: string, name: string): Promise<boolean> {
	const { address } = await suiClient().resolveNameServiceAddress({ name: domainOf(name) });
	if (address && address !== player) throw new NameError(409, 'That name is taken.');
	return !!address;
}

/** Make a name for a player in place of the one they had. */
async function makeName(player: string, name: string) {
	const client = suiClient();
	const kit = suins();
	const record = await kit.getNameRecord(ARCADE_DOMAIN);
	if (!record?.nftId) throw new Error(`The arcade does not have ${ARCADE_DOMAIN}.`);
	const parentNft = record.nftId;
	const old = nameIn((await client.defaultNameServiceName({ address: player })).data.name);
	// a name from before the arcade's new one may not be there under the new one
	const replaces = old && (await client.resolveNameServiceAddress({ name: domainOf(old) })).address === player;
	for (let attempt = 1; ; attempt++) {
		const tx = new Transaction();
		const names = new SuinsTransaction(kit, tx);
		if (replaces) names.removeLeafSubName({ parentNft, name: domainOf(old) });
		names.createLeafSubName({ parentNft, name: domainOf(name), targetAddress: player });
		try {
			const sent = await client.signAndExecuteTransaction({ transaction: tx, signer: arcadeSigner() });
			if (sent.FailedTransaction) throw new Error(sent.FailedTransaction.status.error?.message);
			await client.waitForTransaction({ digest: sent.Transaction.digest });
			return;
		} catch (err) {
			// every name is made with the arcade's own name, so two at the same moment can cross: one of them goes again
			if (await isMade(player, name)) return;
			if (attempt === 4) throw err;
			await new Promise((r) => setTimeout(r, 250 * attempt));
		}
	}
}

const rude = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
const NEVER = /admin|moderator|official|support|nazi|hitler|kkk/;
/** Names that would pass as the arcade, the Lofi team or Sui. */
const RESERVED = ['arcade', 'enoki', 'help', 'lofi', 'lofiarcade', 'lofisnowarcade', 'lofiteam', 'lofitheyeti', 'mod', 'mysten', 'playlofi', 'staff', 'sui', 'suins', 'team', 'walrus'];

function isWelcome(name: string) {
	const plain = name.replaceAll('-', '');
	return !rude.hasMatch(name) && !rude.hasMatch(plain) && !NEVER.test(plain) && !RESERVED.includes(plain);
}
