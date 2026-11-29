import type { GameKey } from '../../shared/games';

export interface SignedTicket {
	game: number;
	score: number;
	nonce: string;
	expiresMs: number;
	/** base64 ed25519 signature */
	signature: string;
}

async function post<T>(path: string, body: unknown): Promise<T> {
	const res = await fetch(path, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		const err = new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
		(err as Error & { status?: number }).status = res.status;
		throw err;
	}
	return data as T;
}

export function startRun(game: GameKey, player: string) {
	return post<{ token: string }>('/api/run/start', { game, player });
}

export function finishRun(token: string, score: number) {
	return post<{ ticket: SignedTicket }>('/api/run/finish', { token, score });
}

/** Ask the server to pay gas. Returns null when sponsorship is not set up. */
export async function sponsor(sender: string, transactionKindBytes: string) {
	try {
		return await post<{ bytes: string; digest: string }>('/api/sponsor', { sender, transactionKindBytes });
	} catch (e) {
		if ((e as { status?: number }).status === 501) return null;
		throw e;
	}
}

export function executeSponsored(digest: string, signature: string) {
	return post<{ digest: string }>('/api/execute', { digest, signature });
}

/** Ask the server to publish a fresh Walrus snapshot. Safe to call often; the server rate-limits it. */
export function requestSnapshot() {
	return fetch('/api/snapshot', { method: 'POST' }).catch(() => undefined);
}
