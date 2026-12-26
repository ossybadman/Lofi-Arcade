import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { env } from './env.js';

let client: SuiGrpcClient | null = null;
export function suiClient() {
	const e = env();
	client ??= new SuiGrpcClient({ network: e.network, baseUrl: e.grpcUrl });
	return client;
}

let signer: Ed25519Keypair | null = null;
export function arcadeSigner() {
	const secret = env().signerSecret;
	if (!secret) throw new Error('ARCADE_SIGNER_SECRET is not set');
	signer ??= Ed25519Keypair.fromSecretKey(secret);
	return signer;
}

const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : 0);

export async function readArcade() {
	const { object } = await suiClient().getObject({ objectId: env().arcadeId, include: { json: true } });
	const j = (object.json ?? {}) as Record<string, unknown>;
	return {
		blobId: typeof j.leaderboard_blob_id === 'string' ? j.leaderboard_blob_id : '',
		updatedMs: num(j.leaderboard_updated_ms),
		usedTicketsId: String((j.used_tickets as { id?: string } | undefined)?.id ?? ''),
		games: (Array.isArray(j.games) ? (j.games as Record<string, unknown>[]) : []).map((g) => ({
			plays: num(g.plays),
			players: num(g.players),
			topScore: num(g.top_score),
		})),
	};
}
