import { Transaction } from '@mysten/sui/transactions';
import { applyEvents, readScoreEvents } from '../../shared/build-snapshot.js';
import { LEADERBOARD_START_MS, emptySnapshot, type LeaderboardSnapshot } from '../../shared/snapshot.js';
import { env } from './env.js';
import { arcadeSigner, readArcade, suiClient } from './sui.js';
import { getBlobJson, putBlob } from './walrus.js';

/** Every saved score asks for a refresh; this stops it from running more than twice a minute. */
const MIN_INTERVAL_MS = 30_000;
const MAX_PAGES = 60;
const TOO_SOON = 'Updated recently';

/**
 * Builds the leaderboard and play counts from on-chain ScoreSubmitted events, stores the
 * result on Walrus, and points the Arcade object at the new blob.
 *
 * Each snapshot carries the event cursor and every player's best, so the next run only
 * reads new events. If the previous blob is gone (for example it expired), the snapshot is
 * rebuilt from the events the node still has. Any other read error stops the run, so a brief
 * Walrus outage can't wipe older scores.
 *
 * `force` publishes even when nothing changed, which renews the blob before it expires.
 */
export async function publishLeaderboard(force = false) {
	const e = env();
	const arcade = await readArcade();
	if (!force && Date.now() - arcade.updatedMs < MIN_INTERVAL_MS) {
		return { skipped: true, reason: TOO_SOON, blobId: arcade.blobId };
	}

	let base: LeaderboardSnapshot | null = null;
	if (arcade.blobId) {
		base = await getBlobJson<LeaderboardSnapshot>(e.walrusAggregator, arcade.blobId);
		if (base && (base.version !== 1 || base.arcadeId !== e.arcadeId || base.since !== LEADERBOARD_START_MS)) base = null;
	}
	const rebuilt = !base;
	base ??= emptySnapshot(e.network, e.packageId, e.arcadeId);

	const client = suiClient();
	// event types always carry the original package id, even after upgrades
	const eventType = `${e.originalPackageId}::arcade::ScoreSubmitted`;
	const { events, cursor } = await readScoreEvents(
		(after) => client.listEvents(after ? { filter: { eventType }, after, limit: 50 } : { filter: { eventType }, order: 'ascending', limit: 50 }),
		base.cursor,
		MAX_PAGES,
	);

	if (events.length === 0 && arcade.blobId && !force && !rebuilt) {
		return { skipped: true, reason: 'No new scores', blobId: arcade.blobId };
	}

	const snap = applyEvents(base, events);
	snap.cursor = cursor;
	snap.generatedAt = Date.now();
	snap.previousBlobId = arcade.blobId || null;

	const blobId = await putBlob(e.walrusPublisher, e.walrusEpochs, JSON.stringify(snap));

	const tx = new Transaction();
	tx.moveCall({
		target: `${e.packageId}::arcade::set_leaderboard`,
		arguments: [tx.object(e.arcadeId), tx.pure.string(blobId), tx.object.clock()],
	});
	const result = await client.signAndExecuteTransaction({ transaction: tx, signer: arcadeSigner() });
	if (result.FailedTransaction) {
		throw new Error(`Stored blob ${blobId} but could not update the pointer: ${result.FailedTransaction.status.error?.message ?? 'failed'}`);
	}
	return { blobId, digest: result.Transaction.digest, newEvents: events.length };
}

/**
 * A page asks for a fresh leaderboard as soon as its score is saved, but a closed page cannot. So each save looks
 * again a little later. When the page got there first there is nothing new, and this does nothing.
 */
export async function publishLater() {
	for (let i = 0; i < 4; i++) {
		await new Promise((r) => setTimeout(r, MIN_INTERVAL_MS + 2000));
		if ((await publishLeaderboard()).reason !== TOO_SOON) return;
	}
}
