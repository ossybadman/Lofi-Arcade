import { useDAppKit, useWalletConnection, useWallets } from '@mysten/dapp-kit-react';
import { isEnokiWallet, isGoogleWallet } from '@mysten/enoki';
import { useCallback, useEffect, useRef, useState } from 'react';
import { explorerAccount } from '../config';
import { dropOldSignIn } from '../dapp-kit';
import { useBadges } from '../lib/badges';
import { bestBadge } from '../lib/best-badge';
import { useName } from '../lib/names';
import { BadgeArt, Badges } from './Badges';
import { PlayerName } from './PlayerName';

export function WalletButton({ onSignIn, playing }: { onSignIn: () => void; playing: boolean }) {
	const connection = useWalletConnection();
	const dAppKit = useDAppKit();
	const [menu, setMenu] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	const badges = useBadges(connection.account?.address);
	const best = bestBadge(badges.data ?? []);
	const name = useName(connection.account?.address).data;
	const justSignedIn = useRef(false);

	// a player who signs in and has no name yet gets to pick one: the menu opens for them, once
	useEffect(() => {
		if (connection.status === 'connecting') justSignedIn.current = true;
		if (!justSignedIn.current || playing || name === undefined) return;
		justSignedIn.current = false;
		if (!name) setMenu(true);
	}, [connection.status, playing, name]);

	// Space starts a run even with the menu open, so it must not be in the way when the run ends
	useEffect(() => {
		if (playing) setMenu(false);
	}, [playing]);

	useEffect(() => {
		if (!menu) return;
		const close = (e: MouseEvent) => {
			if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false);
		};
		const escape = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
		document.addEventListener('mousedown', close);
		document.addEventListener('keydown', escape);
		return () => {
			document.removeEventListener('mousedown', close);
			document.removeEventListener('keydown', escape);
		};
	}, [menu]);

	// only Google (zkLogin) sign in is supported: drop any browser wallet that reconnects on its own
	const otherWallet = !!connection.wallet && !isEnokiWallet(connection.wallet);
	useEffect(() => {
		if (otherWallet) void dAppKit.disconnectWallet();
	}, [otherWallet, dAppKit]);

	useEffect(() => {
		if (connection.wallet && isEnokiWallet(connection.wallet)) void dropOldSignIn(connection.wallet);
	}, [connection.wallet]);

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
	return (
		<div className="wallet-menu" ref={ref}>
			<button
				className={best ? `avatar-btn tier-${best.tier}` : 'avatar-btn'}
				onClick={() => setMenu((m) => !m)}
				aria-expanded={menu}
				aria-label="Your account"
			>
				{best ? <BadgeArt {...best} /> : <Person />}
			</button>
			{menu && (
				<div className="wallet-pop" role="dialog" aria-label="Your account">
					<PlayerName player={connection.account.address} />
					<Badges player={connection.account.address} />
					<div className="account-links">
						<button
							onClick={() => {
								setMenu(false);
								void navigator.clipboard?.writeText(connection.account!.address).catch(() => undefined);
							}}
						>
							Copy address
						</button>
						<a href={explorerAccount(connection.account.address)} target="_blank" rel="noreferrer">
							View on Suiscan
						</a>
						<button
							onClick={() => {
								setMenu(false);
								void dAppKit.disconnectWallet();
							}}
						>
							Sign out
						</button>
					</div>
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

/** Head and shoulders, for a player with no badge yet. */
function Person() {
	return (
		<svg viewBox="0 0 44 44" aria-hidden="true">
			<circle cx="22" cy="17" r="7.5" />
			<path d="M7 44c0-10 6.500-16 15-16s15 6 15 16z" />
		</svg>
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
