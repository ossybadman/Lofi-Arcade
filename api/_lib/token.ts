import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { GameKey } from '../../shared/games.js';

/** A run token proves when a run started and who played it. It is signed, not stored. */
export interface RunClaims {
	/** game */
	g: GameKey;
	/** player address */
	p: string;
	/** start time, ms */
	t: number;
	/** ticket nonce (u64 as decimal string), fixed per run so a run can be saved once */
	n: string;
}

const b64url = (b: Buffer) => b.toString('base64url');

function mac(secret: string, body: string) {
	return createHmac('sha256', secret).update(body).digest();
}

export function issueRunToken(secret: string, game: GameKey, player: string, now = Date.now()): string {
	// 63-bit nonce so it always fits in a u64 and in JS bigint/decimal without surprises
	const n = (randomBytes(8).readBigUInt64BE() >> 1n).toString();
	const claims: RunClaims = { g: game, p: player, t: now, n };
	const body = b64url(Buffer.from(JSON.stringify(claims)));
	return `${body}.${b64url(mac(secret, body))}`;
}

export function verifyRunToken(secret: string, token: string): RunClaims | null {
	const [body, sig] = token.split('.');
	if (!body || !sig) return null;
	const expected = mac(secret, body);
	const given = Buffer.from(sig, 'base64url');
	if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
	try {
		const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as RunClaims;
		if ((claims.g !== 'runner' && claims.g !== 'stack') || typeof claims.p !== 'string' || typeof claims.t !== 'number' || !/^\d+$/.test(claims.n)) return null;
		return claims;
	} catch {
		return null;
	}
}
