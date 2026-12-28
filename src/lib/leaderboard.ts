import type { LeaderboardSnapshot } from '../../shared/snapshot';
import { ARCADE_ID, walrusBlobUrl } from '../config';
import { dAppKit } from '../dapp-kit';

/** Where the newest leaderboard is on Walrus. The Arcade object on Sui knows it. */
export async function fetchArcade() {
	const client = dAppKit.getClient();
	const { object } = await client.getObject({ objectId: ARCADE_ID, include: { json: true } });
	const { leaderboard_blob_id: id } = (object.json ?? {}) as Record<string, unknown>;
	return { blobId: typeof id === 'string' ? id : '' };
}

/** Download a leaderboard snapshot from a Walrus aggregator. */
export async function fetchSnapshot(blobId: string): Promise<LeaderboardSnapshot> {
	const res = await fetch(walrusBlobUrl(blobId));
	if (!res.ok) throw new Error(`Walrus returned ${res.status}`);
	return (await res.json()) as LeaderboardSnapshot;
}

export const shortAddress = (a: string) => (a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);
