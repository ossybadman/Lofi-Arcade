import { Transaction } from '@mysten/sui/transactions';
import { applyEvents, parseScoreEvent, type ScoreEvent } from '../shared/build-snapshot.js';
import { emptySnapshot, type LeaderboardSnapshot } from '../shared/snapshot.js';
import { env } from './_lib/env.js';
import { fail, json } from './_lib/http.js';
import { arcadeSigner, readArcade, suiClient } from './_lib/sui.js';
import { getBlobJson, putBlob } from './_lib/walrus.js';

/** Players can trigger a refresh after saving; this stops it from running more than twice a minute. */
const MIN_INTERVAL_MS = 30_000;
const MAX_PAGES = 60;

/**
 * Builds the leaderboard and play counts from on-chain ScoreSubmitted events, stores the
 * result on Walrus, and points the Arcade object at the new blob.
 *
 * Each snapshot carries the event cursor and every player's best, so the next run only
 * reads new events. If the previous blob can't be read (for example it expired), the
 * snapshot is rebuilt from the start of the event history.
 *
 * GET is used by the daily Vercel cron (which also renews the blob before it expires).
 * POST is called by the site after a player saves a score.
 */
async function handle(request: Request) {
	const e = env();
	if (!e.packageId || !e.arcadeId || !e.signerSecret) return fail(503, 'Leaderboard publishing is not configured.');
	const isCron = !!e.cronSecret && request.headers.get('authorization') === `Bearer ${e.cronSecret}`;
	if (request.method === 'GET' && !isCron) return fail(401, 'Unauthorized.');

	const arcade = await readArcade();
	if (!isCron && Date.now() - arcade.updatedMs < MIN_INTERVAL_MS) {
		return json({ skipped: true, reason: 'Updated recently', blobId: arcade.blobId });
	}

	let base: LeaderboardSnapshot | null = null;
	if (arcade.blobId) {
		base = await getBlobJson<LeaderboardSnapshot>(e.walrusAggregator, arcade.blobId).catch(() => null);
		if (base && (base.version !== 1 || base.arcadeId !== e.arcadeId)) base = null;
	}
	base ??= emptySnapshot(e.network, e.packageId, e.arcadeId);

	const client = suiClient();
	// event types always carry the original package id, even after upgrades
	const eventType = `${e.originalPackageId}::arcade::ScoreSubmitted`;
	const events: ScoreEvent[] = [];
	let cursor = base.cursor;
	for (let i = 0; i < MAX_PAGES; i++) {
		const page = cursor
			? await client.listEvents({ filter: { eventType }, after: cursor, limit: 50 })
			: await client.listEvents({ filter: { eventType }, order: 'ascending', limit: 50 });
		for (const ev of page.events) {
			const parsed = parseScoreEvent(ev.json);
			if (parsed) events.push(parsed);
		}
		if (page.endCursor) cursor = page.endCursor;
		if (!page.hasNextPage) break;
	}

	if (events.length === 0 && arcade.blobId && !isCron) {
		return json({ skipped: true, reason: 'No new scores', blobId: arcade.blobId });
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
		return fail(502, `Stored blob ${blobId} but could not update the pointer: ${result.FailedTransaction.status.error?.message ?? 'failed'}`);
	}
	return json({ blobId, digest: result.Transaction.digest, newEvents: events.length });
}

export const GET = handle;
export const POST = handle;
