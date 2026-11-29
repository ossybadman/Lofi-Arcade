import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { GameStage } from './components/GameStage';
import { Leaderboard } from './components/Leaderboard';
import { ConnectDialog, WalletButton } from './components/Wallet';
import { NETWORK, ON_CHAIN } from './config';
import { GAME_IDS, GAME_NAMES, type GameId } from './games/types';

function gameFromHash(): GameId {
	return window.location.hash === '#stack' ? 'stack' : 'runner';
}

export function App() {
	const [gameId, setGameId] = useState<GameId>(gameFromHash);
	const [connectOpen, setConnectOpen] = useState(false);
	const queryClient = useQueryClient();

	useEffect(() => {
		const onHash = () => setGameId(gameFromHash());
		window.addEventListener('hashchange', onHash);
		return () => window.removeEventListener('hashchange', onHash);
	}, []);

	const pick = (g: GameId) => {
		setGameId(g);
		history.replaceState(null, '', `#${g}`);
	};

	const onScoreSaved = useCallback(() => {
		void queryClient.invalidateQueries({ queryKey: ['arcade'] });
	}, [queryClient]);
	const openConnect = useCallback(() => setConnectOpen(true), []);
	const closeConnect = useCallback(() => setConnectOpen(false), []);

	return (
		<div className="app">
			<header className="topbar">
				<a className="brand" href="#runner" onClick={() => pick('runner')}>
					<img src="/art/lofi-head.png" alt="" width={40} height={40} />
					<span>
						Lofi <em>Snow</em> Arcade
					</span>
				</a>
				<div className="topbar-right">
					{ON_CHAIN && <span className="net-pill">{NETWORK}</span>}
					<WalletButton onOpen={openConnect} />
				</div>
			</header>

			<main className="layout">
				<div className="play-col">
					<nav className="tabs" role="tablist" aria-label="Choose a game">
						{GAME_IDS.map((g) => (
							<button key={g} role="tab" aria-selected={gameId === g} className="tab" onClick={() => pick(g)}>
								{GAME_NAMES[g]}
							</button>
						))}
					</nav>
					<GameStage gameId={gameId} onRequestConnect={openConnect} onScoreSaved={onScoreSaved} />
				</div>

				<aside className="side-col">
					<section className="panel hero-card">
						<img src="/art/lofi-flag.png" alt="Lofi the Yeti holding a Sui flag on an iceberg" />
						<div>
							<h2>Code like a yeti</h2>
							<p>
								Two quick games starring Lofi. Play as a guest, or connect to keep your best runs on Sui and climb the
								Walrus-backed leaderboard. Hit score milestones to collect Bronze, Silver and Gold badges.
							</p>
						</div>
					</section>
					<Leaderboard initialGame={gameId} />
				</aside>
			</main>

			<footer className="site-foot">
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
