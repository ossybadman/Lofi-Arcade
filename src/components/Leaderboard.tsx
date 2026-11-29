import { useCurrentAccount } from '@mysten/dapp-kit-react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { GAME_ID, type GameKey } from '../../shared/games';
import { ARCADE_ID, ON_CHAIN, PACKAGE_ID, explorerAccount, explorerObject, walrusBlobUrl } from '../config';
import { GAME_NAMES } from '../games/types';
import { fetchArcade, fetchSnapshot, shortAddress } from '../lib/leaderboard';

function timeAgo(ms: number) {
	if (!ms) return 'never';
	const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
	if (s < 60) return `${s}s ago`;
	if (s < 3600) return `${Math.round(s / 60)} min ago`;
	if (s < 86400) return `${Math.round(s / 3600)} h ago`;
	return `${Math.round(s / 86400)} d ago`;
}

export function Leaderboard({ initialGame }: { initialGame: GameKey }) {
	const [game, setGame] = useState<GameKey>(initialGame);
	const account = useCurrentAccount();
	useEffect(() => setGame(initialGame), [initialGame]);

	const arcade = useQuery({
		queryKey: ['arcade'],
		queryFn: fetchArcade,
		enabled: ON_CHAIN,
		refetchInterval: 20_000,
	});
	const blobId = arcade.data?.blobId ?? '';
	const snapshot = useQuery({
		queryKey: ['snapshot', blobId],
		queryFn: () => fetchSnapshot(blobId),
		enabled: !!blobId,
		staleTime: Infinity,
	});

	if (!ON_CHAIN) {
		return (
			<section className="panel leaderboard" aria-labelledby="lb-title">
				<h2 id="lb-title">Leaderboard</h2>
				<p className="muted">The leaderboard appears here once the arcade contract is live on Sui.</p>
			</section>
		);
	}

	const live = arcade.data?.games[GAME_ID[game]];
	const snap = snapshot.data?.games[game];
	const rows = snap?.top.slice(0, 10) ?? [];
	const myRank = account && snap ? snap.top.findIndex((r) => r.player === account.address) : -1;
	const myBest = account && snap ? snap.bests[account.address]?.score : undefined;

	return (
		<section className="panel leaderboard" aria-labelledby="lb-title">
			<div className="panel-head">
				<h2 id="lb-title">Leaderboard</h2>
				<div className="seg" role="tablist" aria-label="Leaderboard game">
					{(['runner', 'stack'] as GameKey[]).map((g) => (
						<button key={g} role="tab" aria-selected={game === g} onClick={() => setGame(g)}>
							{GAME_NAMES[g]}
						</button>
					))}
				</div>
			</div>

			<div className="counters">
				<div>
					<span className="num">{live ? live.plays.toLocaleString() : '–'}</span>
					<span className="lbl">runs saved</span>
				</div>
				<div>
					<span className="num">{live ? live.players.toLocaleString() : '–'}</span>
					<span className="lbl">players</span>
				</div>
				<div>
					<span className="num">{live ? live.topScore.toLocaleString() : '–'}</span>
					<span className="lbl">record</span>
				</div>
			</div>

			{arcade.isError && <p className="save-error">Could not reach Sui. Retrying…</p>}
			{!blobId && arcade.isSuccess && <p className="muted">No scores yet. Save a run to claim the top spot.</p>}
			{snapshot.isLoading && <p className="muted">Loading the leaderboard from Walrus…</p>}
			{snapshot.isError && <p className="save-error">Could not load the snapshot from Walrus.</p>}

			{rows.length > 0 && (
				<ol className="lb-rows">
					{rows.map((r, i) => (
						<li key={r.player} className={account?.address === r.player ? 'me' : undefined}>
							<span className="rank">{i + 1}</span>
							<a className="who" href={explorerAccount(r.player)} target="_blank" rel="noreferrer">
								{account?.address === r.player ? 'You' : shortAddress(r.player)}
							</a>
							<span className="pts">{r.score.toLocaleString()}</span>
						</li>
					))}
				</ol>
			)}
			{account && myBest !== undefined && myRank >= 10 && (
				<p className="muted small">
					You are #{myRank + 1} with {myBest.toLocaleString()}.
				</p>
			)}

			<footer className="provenance">
				<p>
					Live counts are read from the{' '}
					<a href={explorerObject(ARCADE_ID)} target="_blank" rel="noreferrer">
						Arcade object on Sui
					</a>
					. Rankings are a snapshot stored on Walrus
					{blobId ? (
						<>
							{' '}
							(
							<a href={walrusBlobUrl(blobId)} target="_blank" rel="noreferrer">
								blob {blobId.slice(0, 8)}…
							</a>
							, updated {timeAgo(arcade.data?.updatedMs ?? 0)})
						</>
					) : null}
					.
				</p>
				<p className="muted small">
					Package{' '}
					<a href={explorerObject(PACKAGE_ID)} target="_blank" rel="noreferrer">
						{shortAddress(PACKAGE_ID)}
					</a>
				</p>
			</footer>
		</section>
	);
}
