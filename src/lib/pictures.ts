import { dAppKit } from '../dapp-kit';

async function post<T>(body: unknown): Promise<T> {
	const res = await fetch('/api/pictures', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error((data as { error?: string }).error ?? 'Could not move the pictures');
	return data as T;
}

/** Point this player's badges and clothes at the current site. Their Google sign in signs for it, and the arcade pays. */
export async function refreshPictures(player: string) {
	const offer = await post<{ done?: true; bytes?: string; token?: string }>({ player });
	if (offer.done || !offer.bytes || !offer.token) return;
	const { signature } = await dAppKit.signTransaction({ transaction: offer.bytes });
	await post({ token: offer.token, signature });
}
