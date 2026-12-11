import { useDAppKit, useWalletConnection, useWallets } from '@mysten/dapp-kit-react';
import { isEnokiWallet, isGoogleWallet } from '@mysten/enoki';
import { useCallback, useEffect, useRef, useState } from 'react';
import { explorerAccount } from '../config';
import { shortAddress } from '../lib/leaderboard';

export function WalletButton({ onSignIn }: { onSignIn: () => void }) {
	const connection = useWalletConnection();
	const dAppKit = useDAppKit();
	const [menu, setMenu] = useState(false);
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!menu) return;
		const close = (e: MouseEvent) => {
			if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false);
		};
		document.addEventListener('mousedown', close);
		return () => document.removeEventListener('mousedown', close);
	}, [menu]);

	// only Google (zkLogin) sign in is supported: drop any browser wallet that reconnects on its own
	const otherWallet = !!connection.wallet && !isEnokiWallet(connection.wallet);
	useEffect(() => {
		if (otherWallet) void dAppKit.disconnectWallet();
	}, [otherWallet, dAppKit]);

	if (connection.status === 'connecting' || connection.status === 'reconnecting') {
		return (
			<button className="wallet-btn" disabled>
				Signing in…
			</button>
		);
	}
	if (!connection.account || !connection.wallet || otherWallet) {
		return (
			<button className="wallet-btn" onClick={onSignIn}>
				Sign in
			</button>
		);
	}
	const viaGoogle = isGoogleWallet(connection.wallet);
	return (
		<div className="wallet-menu" ref={ref}>
			<button className="wallet-btn connected" onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
				<span className="dot" aria-hidden="true" />
				{viaGoogle ? 'Google · ' : ''}
				{shortAddress(connection.account.address)}
			</button>
			{menu && (
				<div className="wallet-pop" role="menu">
					<p className="muted small">
						{viaGoogle ? 'Signed in with Google (zkLogin)' : `Connected with ${connection.wallet.name}`}
					</p>
					<a href={explorerAccount(connection.account.address)} target="_blank" rel="noreferrer">
						View account on Suiscan
					</a>
					<button
						className="link-btn"
						onClick={() => {
							setMenu(false);
							void navigator.clipboard?.writeText(connection.account!.address).catch(() => undefined);
						}}
					>
						Copy address
					</button>
					<button
						className="link-btn danger"
						onClick={() => {
							setMenu(false);
							void dAppKit.disconnectWallet();
						}}
					>
						Sign out
					</button>
				</div>
			)}
		</div>
	);
}

/**
 * The sign in popup: one Continue with Google button (zkLogin). Until Google sign in is set up,
 * the button is a placeholder that does nothing.
 */
export function SignInDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
	const wallets = useWallets();
	const dAppKit = useDAppKit();
	const connection = useWalletConnection();
	const dialogRef = useRef<HTMLDialogElement>(null);
	const google = wallets.find((w) => isEnokiWallet(w) && isGoogleWallet(w));

	useEffect(() => {
		const d = dialogRef.current;
		if (!d) return;
		if (open && !d.open) d.showModal();
		if (!open && d.open) d.close();
	}, [open]);

	// close once signed in
	useEffect(() => {
		if (open && connection.isConnected) onClose();
	}, [open, connection.isConnected, onClose]);

	const signIn = useCallback(() => {
		if (google) void dAppKit.connectWallet({ wallet: google }).catch(() => undefined);
	}, [google, dAppKit]);

	return (
		<dialog ref={dialogRef} className="connect-dialog" onClose={onClose} onCancel={onClose}>
			<div className="connect-head">
				<h2>Sign in</h2>
				<button className="icon-btn" onClick={onClose} aria-label="Close">
					✕
				</button>
			</div>
			<button className="btn btn-google" onClick={signIn}>
				<GoogleMark /> Continue with Google
			</button>
		</dialog>
	);
}

function GoogleMark() {
	return (
		<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
			<path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
			<path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
			<path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
			<path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
		</svg>
	);
}
