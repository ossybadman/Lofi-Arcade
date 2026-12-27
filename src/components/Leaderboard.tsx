import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { GAME_ID, type GameKey } from '../../shared/games';
import { ON_CHAIN, explorerAccount } from '../config';
import { GAME_IDS, GAME_NAMES } from '../games/types';
import { fetchArcade, fetchSnapshot, shortAddress } from '../lib/leaderboard';
import { useName } from '../lib/names';
import { Handle } from './PlayerName';

export function Leaderboard({ initialGame }: { initialGame: GameKey }) {
	const [game, setGame] = useState<GameKey>(initialGame);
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
			<section className="leaderboard" aria-labelledby="lb-title">
				<h2 id="lb-title">Leaderboard</h2>
				<p className="muted">The leaderboard appears here once the arcade contract is live on Sui.</p>
			</section>
		);
	}

	const live = arcade.data?.games[GAME_ID[game]];
	const snap = snapshot.data?.games[game];
	const rows = snap?.top.slice(0, 10) ?? [];

	return (
		<section className="leaderboard" aria-labelledby="lb-title">
			<div className="panel-head">
				<h2 id="lb-title">Leaderboard</h2>
				{live && live.plays > 0 && (
					<span className="lb-meta">
						{live.players.toLocaleString()} {live.players === 1 ? 'player' : 'players'}
					</span>
				)}
			</div>
			<div className="seg" role="tablist" aria-label="Leaderboard game">
				{(GAME_IDS as GameKey[]).map((g) => (
					<button key={g} role="tab" aria-selected={game === g} aria-label={GAME_NAMES[g]} onClick={() => setGame(g)}>
						{GAME_NAMES[g].split(' ')[0]}
					</button>
				))}
			</div>

			{arcade.isError && <p className="save-error">Could not reach Sui. Retrying…</p>}
			{snapshot.isError && <p className="save-error">Could not load the leaderboard from Walrus.</p>}
			{snapshot.isLoading && <p className="muted lb-note">Loading…</p>}
			{arcade.isSuccess && (!blobId || (snapshot.data && rows.length === 0)) && <p className="muted lb-note">No scores yet.</p>}

			{rows.length > 0 && (
				<ol className="lb-rows">
					{rows.map((r, i) => (
						<li key={r.player}>
							<span className="rank">{i + 1}</span>
							<Player address={r.player} />
							<span className="pts">{r.score.toLocaleString()}</span>
						</li>
					))}
				</ol>
			)}
		</section>
	);
}

/** Who a score belongs to: the name they picked, or their short address until they have one. */
function Player({ address }: { address: string }) {
	const name = useName(address);
	return (
		<a className={name.data ? 'who named' : 'who'} href={explorerAccount(address)} target="_blank" rel="noreferrer">
			{name.data ? <Handle name={name.data} /> : name.isPending ? null : shortAddress(address)}
		</a>
	);
}
