import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, toBase64 } from '@mysten/sui/utils';
import { ARCADE_ID, PACKAGE_ID } from '../config';
import { dAppKit } from '../dapp-kit';
import { executeSponsored, sponsor, type SignedTicket } from './api';

export interface EarnedBadge {
	game: number;
	tier: number;
}

export interface SubmitOutcome {
	digest: string;
	sponsored: boolean;
	newBest: boolean;
	badges: EarnedBadge[];
}

const ABORTS: Record<number, string> = {
	2: 'The arcade is not set up to accept scores yet.',
	3: 'The score signature was rejected.',
	4: 'This score ticket expired. Play another run and save it right away.',
	5: 'This run was already saved.',
};

function friendlyError(message?: string) {
	const m = message?.match(/abort[^0-9]*(\d+)/i) ?? message?.match(/code[^0-9]*(\d+)/i);
	const code = m ? Number(m[1]) : NaN;
	return ABORTS[code] ?? message ?? 'The transaction failed.';
}

function buildSubmitTx(ticket: SignedTicket) {
	const tx = new Transaction();
	tx.moveCall({
		target: `${PACKAGE_ID}::arcade::submit_score`,
		arguments: [
			tx.object(ARCADE_ID),
			tx.pure.u8(ticket.game),
			tx.pure.u64(ticket.score),
			tx.pure.u64(BigInt(ticket.nonce)),
			tx.pure.u64(ticket.expiresMs),
			tx.pure.vector('u8', Array.from(fromBase64(ticket.signature))),
			tx.object.clock(),
		],
	});
	return tx;
}

/**
 * Record a signed score on Sui. Uses a sponsored (gas-free) transaction when the
 * server has sponsorship set up, otherwise the player's wallet pays the gas.
 */
export async function submitScore(sender: string, ticket: SignedTicket): Promise<SubmitOutcome> {
	const client = dAppKit.getClient();
	const tx = buildSubmitTx(ticket);
	let digest: string;
	let sponsored = false;

	const kind = await tx.build({ client, onlyTransactionKind: true });
	const sponsoredTx = await sponsor(sender, toBase64(kind));
	if (sponsoredTx) {
		const signed = await dAppKit.signTransaction({ transaction: sponsoredTx.bytes });
		const res = await executeSponsored(sponsoredTx.digest, signed.signature);
		digest = res.digest;
		sponsored = true;
	} else {
		const own = buildSubmitTx(ticket);
		own.setSender(sender);
		const result = await dAppKit.signAndExecuteTransaction({ transaction: own });
		if (result.FailedTransaction) throw new Error(friendlyError(result.FailedTransaction.status.error?.message));
		digest = result.Transaction.digest;
	}

	const done = await client.waitForTransaction({ digest, include: { events: true } });
	const txResult = done.Transaction ?? done.FailedTransaction;
	if (!txResult.status.success) throw new Error(friendlyError(txResult.status.error?.message));

	const events = txResult.events ?? [];
	const badges: EarnedBadge[] = [];
	let newBest = false;
	for (const e of events) {
		const json = (e.json ?? {}) as Record<string, unknown>;
		if (e.eventType.endsWith('::arcade::BadgeMinted')) badges.push({ game: Number(json.game), tier: Number(json.tier) });
		if (e.eventType.endsWith('::arcade::ScoreSubmitted')) newBest = json.new_best === true || json.new_best === 'true';
	}
	return { digest, sponsored, newBest, badges };
}
