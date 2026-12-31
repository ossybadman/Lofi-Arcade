import { useSyncExternalStore } from 'react';

/** The demo account, once the secret link has been checked. The key itself never comes to the page. */
let address = '';
const listeners = new Set<() => void>();

function tell() {
	for (const listener of listeners) listener();
}

export const demoAddress = () => address || undefined;

export function useDemoAddress() {
	return useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		demoAddress,
		() => undefined,
	);
}

/** Open the demo account when the link carries the secret. A wrong link leaves the page as a guest. */
export async function openDemo() {
	const token = new URLSearchParams(location.search).get('demo');
	if (!token) return;
	try {
		const res = await fetch('/api/demo', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ token }),
		});
		if (!res.ok) return;
		const body = (await res.json()) as { address?: string };
		if (typeof body.address !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(body.address)) return;
		address = body.address.toLowerCase();
		sessionStorage.setItem('lofi-demo', address);
		tell();
	} catch {
		/* the link did not open, so the page stays a guest */
	}
}

/** Leave the demo account. */
export function closeDemo() {
	address = '';
	sessionStorage.removeItem('lofi-demo');
	tell();
}
