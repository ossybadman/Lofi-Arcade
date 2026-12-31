import { createHash, timingSafeEqual } from 'node:crypto';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

/** The demo link is open only when both secrets are set. */
export function demoReady() {
	return Boolean(process.env.DEMO_TOKEN && process.env.DEMO_SIGNER_SECRET);
}

/** Compare the offered token with DEMO_TOKEN. A wrong length does not return early. */
export function demoTokenMatches(offered: string) {
	const expected = process.env.DEMO_TOKEN ?? '';
	if (!expected || !offered) return false;
	const a = createHash('sha256').update(offered).digest();
	const b = createHash('sha256').update(expected).digest();
	return timingSafeEqual(a, b);
}

let demo: Ed25519Keypair | null = null;

/** The demo player's key. It stays on the server. */
export function demoSigner() {
	const secret = process.env.DEMO_SIGNER_SECRET ?? '';
	if (!secret) throw new Error('DEMO_SIGNER_SECRET is not set');
	demo ??= Ed25519Keypair.fromSecretKey(secret);
	return demo;
}
