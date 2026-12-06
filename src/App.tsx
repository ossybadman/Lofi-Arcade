import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { GameStage, type Phase } from './components/GameStage';
import { Leaderboard } from './components/Leaderboard';
import { ConnectDialog, WalletButton } from './components/Wallet';
import { NETWORK, ON_CHAIN } from './config';
import { GAME_IDS, type GameId } from './games/types';

function gameFromHash(): GameId {
	const h = window.location.hash.slice(1);
	return (GAME_IDS as string[]).includes(h) ? (h as GameId) : 'runner';
}

export function App() {
	const [gameId, setGameId] = useState<GameId>(gameFromHash);
	const [connectOpen, setConnectOpen] = useState(false);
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

	const onScoreSaved = useCallback(() => {
		void queryClient.invalidateQueries({ queryKey: ['arcade'] });
	}, [queryClient]);
	const openConnect = useCallback(() => setConnectOpen(true), []);
	const closeConnect = useCallback(() => setConnectOpen(false), []);

	return (
		<div className="app" data-playing={playing ? '' : undefined} data-phase={phase}>
			<main>
				<GameStage
					gameId={gameId}
					onPick={pick}
					onPhaseChange={onPhaseChange}
					onRequestConnect={openConnect}
					onScoreSaved={onScoreSaved}
				/>
			</main>

			<header className="topbar chrome">
				<a className="brand" href="#runner" onClick={() => pick('runner')}>
					<img src="art/lofi-head.png" alt="" width={40} height={40} />
					<span>
						Lofi <em>Snow</em> Arcade
					</span>
				</a>
				<div className="topbar-right">
					{ON_CHAIN && <span className="net-pill">{NETWORK}</span>}
					<button className="ghost-btn" onClick={() => setBoardOpen((o) => !o)} aria-expanded={boardOpen} aria-controls="board">
						Leaderboard
					</button>
					<WalletButton onOpen={openConnect} />
				</div>
			</header>

			{boardOpen && (
				<aside id="board" className="drawer chrome" aria-label="Leaderboard and about">
					<button className="icon-btn drawer-close" onClick={() => setBoardOpen(false)} aria-label="Close leaderboard">
						✕
					</button>
					<section className="panel hero-card">
						<img src="art/lofi-flag.png" alt="Lofi the Yeti holding a Sui flag on an iceberg" />
						<div>
							<h2>Code like a yeti</h2>
							<p>
								Five quick games starring Lofi. Play as a guest, or connect to keep your best runs on Sui and climb the
								Walrus-backed leaderboard. Hit score milestones to collect Bronze, Silver and Gold badges.
							</p>
						</div>
					</section>
					<Leaderboard initialGame={gameId} />
				</aside>
			)}

			<footer className="site-foot chrome">
				<p>
					Built for CLAY Hackathon III on <a href="https://sui.io" target="_blank" rel="noreferrer">Sui</a> and{' '}
					<a href="https://walrus.xyz" target="_blank" rel="noreferrer">Walrus</a>. Lofi the Yeti art ©{' '}
					<a href="https://lofitheyeti.com" target="_blank" rel="noreferrer">Lofi</a>.
				</p>
			</footer>

			<ConnectDialog open={connectOpen} onClose={closeConnect} />
		</div>
	);
}
