import type { LeaderboardSnapshot } from '../../shared/snapshot';
import { ARCADE_ID, walrusBlobUrl } from '../config';
import { dAppKit } from '../dapp-kit';

export interface LiveGameStats {
	plays: number;
	players: number;
	topScore: number;
	topPlayer: string;
}

export interface ArcadeState {
	blobId: string;
	updatedMs: number;
	games: LiveGameStats[];
	/** The scores that earn Bronze, Silver and Gold, by game. */
	badgeTiers: number[][];
}

const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : 0);

/** Read the live counters and the current Walrus pointer from the Arcade object on Sui. */
export async function fetchArcade(): Promise<ArcadeState> {
	const client = dAppKit.getClient();
	const { object } = await client.getObject({ objectId: ARCADE_ID, include: { json: true } });
	const j = (object.json ?? {}) as Record<string, unknown>;
	const games = Array.isArray(j.games) ? (j.games as Record<string, unknown>[]) : [];
	return {
		blobId: typeof j.leaderboard_blob_id === 'string' ? j.leaderboard_blob_id : '',
		updatedMs: num(j.leaderboard_updated_ms),
		games: games.map((g) => ({
			plays: num(g.plays),
			players: num(g.players),
			topScore: num(g.top_score),
			topPlayer: String(g.top_player ?? ''),
		})),
		badgeTiers: Array.isArray(j.badge_tiers) ? (j.badge_tiers as unknown[][]).map((t) => t.map(num)) : [],
	};
}

/** Download a leaderboard snapshot from a Walrus aggregator. */
export async function fetchSnapshot(blobId: string): Promise<LeaderboardSnapshot> {
	const res = await fetch(walrusBlobUrl(blobId));
	if (!res.ok) throw new Error(`Walrus returned ${res.status}`);
	return (await res.json()) as LeaderboardSnapshot;
}

export const shortAddress = (a: string) => (a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);
