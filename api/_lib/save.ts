import { EnokiClient } from '@mysten/enoki/client';
import { bcs } from '@mysten/sui/bcs';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, toBase64 } from '@mysten/sui/utils';
import { ticketMessage } from '../../shared/ticket.js';
import { env } from './env.js';
import { arcadeSigner, readArcade, suiClient } from './sui.js';

export interface FinishedRun {
	player: string;
	/** On-chain game id. */
	game: number;
	score: number;
	/** Fixed per run, so the contract can tell when it already has it. */
	nonce: string;
}

export interface EarnedBadge {
	game: number;
	tier: number;
}

/** Index = on-chain game id. The contract has a save for each game, so an explorer shows which one a score is for. */
const SAVE_CALLS = ['save_avalanche_run', 'save_snowball_stack', 'save_iceberg_hop', 'save_slippery_slope', 'save_blizzard_glide'];

/** A ticket is sent the moment it is signed, so this only has to cover a slow network. */
const TICKET_TTL_MS = 10 * 60 * 1000;

/**
 * Save a finished run on Sui for its player, and return the badges it earned. The arcade signs and sends it,
 * so it does not matter whether the player's page is still open. Sending a run twice is harmless: the
 * contract takes each one once.
 */
export async function saveRun(run: FinishedRun): Promise<EarnedBadge[]> {
	const e = env();
	const client = suiClient();
	const expiresMs = Date.now() + TICKET_TTL_MS;
	const signature = await arcadeSigner().sign(ticketMessage({ arcade: e.arcadeId, ...run, expiresMs }));
	const target = `${e.packageId}::arcade::${SAVE_CALLS[run.game]}`;
	const build = () => {
		const tx = new Transaction();
		tx.moveCall({
			target,
			arguments: [
				tx.object(e.arcadeId),
				tx.pure.address(run.player),
				tx.pure.u64(run.score),
				tx.pure.u64(run.nonce),
				tx.pure.u64(expiresMs),
				tx.pure.vector('u8', Array.from(signature)),
				tx.object.clock(),
			],
		});
		return tx;
	};

	try {
		let digest: string | null = null;
		if (e.enokiPrivateKey) {
			digest = await sendSponsored(build(), target, run.player).catch((err) => {
				console.error('Enoki did not send a save, so the arcade pays for it', err);
				return null;
			});
		}
		if (!digest) {
			const sent = await client.signAndExecuteTransaction({ transaction: build(), signer: arcadeSigner() });
			digest = (sent.Transaction ?? sent.FailedTransaction).digest;
		}
		const done = await client.waitForTransaction({ digest, include: { events: true } });
		const result = done.Transaction ?? done.FailedTransaction;
		if (!result.status.success) throw new Error(result.status.error?.message ?? 'The transaction failed.');
		return result.events
			.filter((ev) => ev.eventType.endsWith('::arcade::BadgeMinted'))
			.map((ev) => ({ game: Number(ev.json?.game), tier: Number(ev.json?.tier) }));
	} catch (err) {
		if (await isSaved(run.nonce)) return [];
		throw err;
	}
}

/** Send a transaction from the arcade's account with Enoki paying the gas. */
async function sendSponsored(tx: Transaction, target: string, player: string): Promise<string> {
	const e = env();
	const signer = arcadeSigner();
	const enoki = new EnokiClient({ apiKey: e.enokiPrivateKey });
	const kind = await tx.build({ client: suiClient(), onlyTransactionKind: true });
	const { bytes, digest } = await enoki.createSponsoredTransaction({
		network: e.network,
		transactionKindBytes: toBase64(kind),
		sender: signer.toSuiAddress(),
		allowedMoveCallTargets: [target],
		allowedAddresses: [player],
	});
	// this key also owns the contract, so it only ever signs the one call it asked for
	const [call, ...rest] = Transaction.from(bytes).getData().commands;
	const m = call?.MoveCall;
	if (rest.length > 0 || !m || `${m.package}::${m.module}::${m.function}` !== target) {
		throw new Error('Enoki sent back a different transaction.');
	}
	const { signature } = await signer.signTransaction(fromBase64(bytes));
	await enoki.executeSponsoredTransaction({ digest, signature });
	return digest;
}

/** Whether the contract already has a run, for example from an earlier try whose answer never arrived. */
async function isSaved(nonce: string): Promise<boolean> {
	try {
		const { usedTicketsId } = await readArcade();
		await suiClient().getDynamicField({ parentId: usedTicketsId, name: { type: 'u64', bcs: bcs.u64().serialize(nonce).toBytes() } });
		return true;
	} catch {
		return false;
	}
}
