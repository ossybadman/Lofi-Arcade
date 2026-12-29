import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GameStage, type Phase } from './components/GameStage';
import { ABOUT, HowToPlay } from './components/HowToPlay';
import { Leaderboard } from './components/Leaderboard';
import { PrivacyLink } from './components/Privacy';
import { SignInDialog, WalletButton } from './components/Wallet';
import { drawAboutScene } from './games/about-scene';
import { GAME_IDS, type GameId } from './games/types';
import { requestSnapshot } from './lib/api';
import { whenLeft } from './lib/leave';
import { keepPainted } from './lib/picture';
import { sendUnsaved } from './lib/saves';

/** The picture in the About card. */
const FLAG = 'art/lofi-flag.png';
/** The night behind it, for as long as the card is open. */
const paintNight = (canvas: HTMLCanvasElement | null) => (canvas ? keepPainted(canvas, drawAboutScene) : undefined);

function gameFromHash(): GameId {
	const h = window.location.hash.slice(1);
	return (GAME_IDS as string[]).includes(h) ? (h as GameId) : 'runner';
}

export function App() {
	const [gameId, setGameId] = useState<GameId>(gameFromHash);
	const [boardOpen, setBoardOpen] = useState(false);
	const [playing, setPlaying] = useState(false);
	const [phase, setPhase] = useState<Phase>('menu');
	const [snowy, setSnowy] = useState(true);
	const queryClient = useQueryClient();

	// loaded ahead, so it is there the moment the card opens. Everything the game itself needs goes first.
	const ahead = useRef<HTMLImageElement>(null);
	useEffect(() => {
		ahead.current = new Image();
		ahead.current.fetchPriority = 'low';
		ahead.current.src = FLAG;
	}, []);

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
	const onPhaseChange = useCallback((p: Phase, onSnow: boolean) => {
		const live = p === 'playing';
		setPlaying(live);
		setPhase(p);
		setSnowy(onSnow);
		if (live) setBoardOpen(false);
	}, []);

	const onScoreSaved = useCallback(async () => {
		void queryClient.invalidateQueries({ queryKey: ['arcade'] });
		await requestSnapshot();
		void queryClient.invalidateQueries({ queryKey: ['arcade'] });
		void queryClient.invalidateQueries({ queryKey: ['collection'] });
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
		return whenLeft(
			(el) => !!el.closest('#board .about-card, #board .drawer-close, [aria-controls="board"]'),
			() => setBoardOpen(false),
		);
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
					<img src="/apple-touch-icon.png?v=3" alt="" width={40} height={40} />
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
						{/* a small night scene from the game world: its sky, its snow, and Lofi on it */}
						<div className="about-scene">
							<canvas ref={paintNight} aria-hidden="true" />
							<svg className="about-ridge" viewBox="0 0 340 50" preserveAspectRatio="none" aria-hidden="true">
								<path d="M0 44 C80 40 160 41 220 43 S300 47 340 37 V50 H0Z" fill="currentColor" />
							</svg>
							<img src={FLAG} alt="Lofi the Yeti holding a Sui flag on an iceberg" />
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

			<footer className="site-foot chrome" data-snowy={snowy ? '' : undefined}>
				<a href="https://hackathon.lofitheyeti.com" target="_blank" rel="noreferrer">
					CLAY Hackathon III
				</a>
				<a href="https://lofitheyeti.com" target="_blank" rel="noreferrer">
					© Lofi
				</a>
				<PrivacyLink />
			</footer>

			<SignInDialog open={signInOpen} onClose={closeSignIn} />
		</div>
	);
}
