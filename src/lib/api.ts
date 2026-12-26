import type { GameKey } from '../../shared/games';

export interface EarnedBadge {
	game: number;
	tier: number;
}

async function post<T>(path: string, body: unknown): Promise<T> {
	const res = await fetch(path, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
		// the browser still delivers it if the page is closed right after
		keepalive: true,
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		const err = new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
		(err as Error & { status?: number }).status = res.status;
		throw err;
	}
	return data as T;
}

/** The token proves to the server when a run started. */
export function startRun(game: GameKey) {
	return post<{ token: string }>('/api/run/start', { game });
}

/** Hand a finished run to the arcade. It saves the score on Sui by itself, and answers with the badges the run earned. */
export function finishRun(token: string, score: number, player: string) {
	return post<{ badges: EarnedBadge[] }>('/api/run/finish', { token, score, player });
}

/** Ask for a name. If it is free, the answer holds what the player's account signs to take it. */
export function offerName(player: string, name: string) {
	return post<{ bytes: string; token: string }>('/api/name', { player, name });
}

/** Take the name that was offered. */
export function takeName(token: string, signature: string) {
	return post<{ name: string }>('/api/name', { token, signature });
}

/**
 * Ask the server to publish a fresh Walrus snapshot. It skips one that comes less than half a minute after
 * the last, so then ask once more: otherwise the score just saved would be missing from the leaderboard.
 */
export async function requestSnapshot() {
	const published = () =>
		fetch('/api/snapshot', { method: 'POST' })
			.then(async (r) => r.ok && !((await r.json()) as { skipped?: boolean }).skipped)
			.catch(() => false);
	if (await published()) return;
	await new Promise((r) => setTimeout(r, 31_000));
	await published();
}
