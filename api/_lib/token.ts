import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { GAME_KEYS, type GameKey } from '../../shared/games.js';

/** A run token proves when a run started. It is signed, not stored. */
export interface RunClaims {
	/** game */
	g: GameKey;
	/** player address, only in runs from pages opened before /api/run/finish took the player */
	p?: string;
	/** start time, ms */
	t: number;
	/** ticket nonce (u64 as decimal string), fixed per run so a run can be saved once */
	n: string;
}

const b64url = (b: Buffer) => b.toString('base64url');

function mac(secret: string, body: string) {
	return createHmac('sha256', secret).update(body).digest();
}

/** Data the server hands out and can trust when it comes back. */
export function seal(secret: string, data: unknown): string {
	const body = b64url(Buffer.from(JSON.stringify(data)));
	return `${body}.${b64url(mac(secret, body))}`;
}

/** What was sealed with the same secret, or null if it was changed. */
export function unseal<T>(secret: string, token: string): T | null {
	const [body, sig] = token.split('.');
	if (!body || !sig) return null;
	const expected = mac(secret, body);
	const given = Buffer.from(sig, 'base64url');
	if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
	return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
}

export function issueRunToken(secret: string, game: GameKey, player?: string, now = Date.now()): string {
	// 63-bit nonce so it always fits in a u64 and in JS bigint/decimal without surprises
	const n = (randomBytes(8).readBigUInt64BE() >> 1n).toString();
	return seal(secret, { g: game, p: player, t: now, n } satisfies RunClaims);
}

export function verifyRunToken(secret: string, token: string): RunClaims | null {
	const claims = unseal<RunClaims>(secret, token);
	if (!claims || !GAME_KEYS.includes(claims.g) || typeof claims.t !== 'number' || !/^\d+$/.test(claims.n)) return null;
	return claims;
}
