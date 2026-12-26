import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { GameStage, type Phase } from './components/GameStage';
import { ABOUT, HowToPlay } from './components/HowToPlay';
import { Leaderboard } from './components/Leaderboard';
import { SignInDialog, WalletButton } from './components/Wallet';
import { GAME_IDS, type GameId } from './games/types';
import { requestSnapshot } from './lib/api';
import { sendUnsaved } from './lib/saves';

function gameFromHash(): GameId {
	const h = window.location.hash.slice(1);
	return (GAME_IDS as string[]).includes(h) ? (h as GameId) : 'runner';
}

export function App() {
	const [gameId, setGameId] = useState<GameId>(gameFromHash);
	const [boardOpen, setBoardOpen] = useState(false);
	const [playing, setPlaying] = useState(false);
	const [phase, setPhase] = useState<Phase>('menu');
	const queryClient = useQueryClient();

	useEffect(() => {
		const onHash = () => setGameId(gameFromHash());
		window.addEventListener('hashchange', onHash);
		return () => window.removeEventListener('hashchange', onHash);
	}, []);

	const pick = useCallback((g: GameId) => {
		setGameId(g);
		history.replaceState(null, '', `#${g}`);
	}, []);

	// while a run is live the page is just the game: hide the floating chrome
	const onPhaseChange = useCallback((p: Phase) => {
		const live = p === 'playing';
		setPlaying(live);
		setPhase(p);
		if (live) setBoardOpen(false);
	}, []);

	const onScoreSaved = useCallback(async () => {
		void queryClient.invalidateQueries({ queryKey: ['arcade'] });
		await requestSnapshot();
		void queryClient.invalidateQueries({ queryKey: ['arcade'] });
		void queryClient.invalidateQueries({ queryKey: ['badges'] });
	}, [queryClient]);
	// scores that could not be saved on an earlier visit go out now, or as soon as the connection is back
	useEffect(() => {
		const send = async () => {
			if (await sendUnsaved()) void onScoreSaved();
		};
		void send();
		window.addEventListener('online', send);
		return () => window.removeEventListener('online', send);
	}, [onScoreSaved]);

	// a click or tap anywhere outside the About card closes it, including the drawer's empty space
	// around the card on phones; the card, its close button and the About toggle handle themselves
	useEffect(() => {
		if (!boardOpen) return;
		const onDown = (e: PointerEvent) => {
			const el = e.target as Element | null;
			if (el?.closest('#board .about-card, #board .drawer-close, [aria-controls="board"]')) return;
			setBoardOpen(false);
		};
		document.addEventListener('pointerdown', onDown);
		return () => document.removeEventListener('pointerdown', onDown);
	}, [boardOpen]);

	const [signInOpen, setSignInOpen] = useState(false);
	const openSignIn = useCallback(() => setSignInOpen(true), []);
	const closeSignIn = useCallback(() => setSignInOpen(false), []);

	return (
		<div className="app" data-playing={playing ? '' : undefined} data-phase={phase}>
			<main>
				<GameStage
					gameId={gameId}
					onPick={pick}
					onPhaseChange={onPhaseChange}
					onScoreSaved={onScoreSaved}
				/>
			</main>

			<header className="topbar chrome">
				<a className="brand" href="#runner" onClick={() => pick('runner')}>
					<img src="apple-touch-icon.png" alt="" width={40} height={40} />
					<span>
						Lofi <em>Snow</em> Arcade
					</span>
				</a>
				<div className="topbar-right">
					<button className="ghost-btn" onClick={() => setBoardOpen((o) => !o)} aria-expanded={boardOpen} aria-controls="board">
						About
					</button>
					<WalletButton onSignIn={openSignIn} playing={playing} />
				</div>
			</header>

			{boardOpen && (
				<aside id="board" className="drawer chrome" aria-label="Leaderboard and about">
					<button className="icon-btn drawer-close" onClick={() => setBoardOpen(false)} aria-label="Close about">
						✕
					</button>
					<section className="panel about-card">
						{/* a small night scene from the game world: sky, moon, stars, and Lofi on a snowy ridge */}
						<div className="about-scene">
							<span className="about-moon" aria-hidden="true" />
							<span className="about-stars" aria-hidden="true" />
							<svg className="about-ridge" viewBox="0 0 340 50" preserveAspectRatio="none" aria-hidden="true">
								<path d="M0 30 C60 10 110 14 170 26 S280 40 340 18 V50 H0Z" fill="#dce5f0" />
								<path d="M0 40 C80 30 160 34 220 40 S300 46 340 36 V50 H0Z" fill="currentColor" />
							</svg>
							<img src="art/lofi-flag.png" alt="Lofi the Yeti holding a Sui flag on an iceberg" />
							<h2>Play with Lofi</h2>
						</div>
						<div className="about-body">
							<p className="about-lead">{ABOUT[gameId]}</p>
							<HowToPlay gameId={gameId} />
							<Leaderboard initialGame={gameId} />
						</div>
					</section>
				</aside>
			)}

			<footer className="site-foot chrome">
				<p>
					{/* phones only have room for the Privacy link */}
					<span className="foot-credits">
						Built for CLAY Hackathon III on <a href="https://sui.io" target="_blank" rel="noreferrer">Sui</a> and{' '}
						<a href="https://walrus.xyz" target="_blank" rel="noreferrer">Walrus</a>. Lofi the Yeti art ©{' '}
						<a href="https://lofitheyeti.com" target="_blank" rel="noreferrer">Lofi</a>.{' '}
					</span>
					<a href="/privacy.html">Privacy</a>
				</p>
			</footer>

			<SignInDialog open={signInOpen} onClose={closeSignIn} />
		</div>
	);
}
