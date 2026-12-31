import { useCurrentAccount } from '@mysten/dapp-kit-react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { GameKey } from '../../shared/games';
import { ON_CHAIN, explorerAccount } from '../config';
import { GAME_IDS, GAME_NAMES } from '../games/types';
import { points } from '../lib/best';
import { useDemoAddress } from '../lib/demo';
import { boardNote } from '../lib/board-note';
import { fetchArcade, fetchSnapshot, shortAddress } from '../lib/leaderboard';
import { useName } from '../lib/names';
import { Handle } from './PlayerName';

export function Leaderboard({ initialGame }: { initialGame: GameKey }) {
	const me = useDemoAddress() ?? useCurrentAccount()?.address;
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

	const rows = snapshot.data?.games[game]?.top.slice(0, 10) ?? [];
	const note = boardNote(arcade, snapshot, rows.length);

	return (
		<section className="leaderboard" aria-labelledby="lb-title">
			<h2 id="lb-title">Leaderboard</h2>
			<div className="seg" role="tablist" aria-label="Leaderboard game">
				{(GAME_IDS as GameKey[]).map((g) => (
					<button key={g} role="tab" aria-selected={game === g} aria-label={GAME_NAMES[g]} onClick={() => setGame(g)}>
						{GAME_NAMES[g].split(' ')[0]}
					</button>
				))}
			</div>

			{note && <p className={arcade.isError || snapshot.isError ? 'save-error' : 'muted lb-note'}>{note}</p>}

			{rows.length > 0 && (
				<ol className="lb-rows">
					{rows.map((r, i) => (
						<li key={r.player} className={r.player === me ? 'mine' : undefined}>
							<span className="rank">{i + 1}</span>
							<Player address={r.player} />
							<span className="pts">{points(r.score)}</span>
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
