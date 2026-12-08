import { useCurrentAccount } from '@mysten/dapp-kit-react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { GAME_ID, type GameKey } from '../../shared/games';
import { ARCADE_ID, NETWORK, ON_CHAIN, ORIGINAL_PACKAGE_ID, PACKAGE_ID, explorerAccount, explorerObject, walrusBlobUrl } from '../config';
import { GAME_IDS, GAME_NAMES } from '../games/types';
import { fetchArcade, fetchSnapshot, shortAddress } from '../lib/leaderboard';

const ACTIVITY_DAYS = 14;

/** Runs per UTC day for the last ACTIVITY_DAYS days, oldest first, zero filled. */
function recentDays(playsByDay: Record<string, number>) {
	const now = new Date();
	const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
	const out: { day: string; runs: number }[] = [];
	for (let i = ACTIVITY_DAYS - 1; i >= 0; i--) {
		const day = new Date(today - i * 86_400_000).toISOString().slice(0, 10);
		out.push({ day, runs: playsByDay[day] ?? 0 });
	}
	return out;
}

function Activity({ playsByDay }: { playsByDay: Record<string, number> }) {
	const days = recentDays(playsByDay);
	const max = Math.max(1, ...days.map((d) => d.runs));
	const total = days.reduce((n, d) => n + d.runs, 0);
	return (
		<figure className="activity" aria-label={`${total} runs in the last ${ACTIVITY_DAYS} days`}>
			<div className="bars">
				{days.map((d) => (
					<span
						key={d.day}
						title={`${d.day}: ${d.runs} ${d.runs === 1 ? 'run' : 'runs'}`}
						className={d.runs ? undefined : 'zero'}
						style={{ height: `${d.runs ? Math.max(12, (d.runs / max) * 100) : 6}%` }}
					/>
				))}
			</div>
			<figcaption>
				{total.toLocaleString()} {total === 1 ? 'run' : 'runs'} in the last {ACTIVITY_DAYS} days
			</figcaption>
		</figure>
	);
}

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
	const showMe = !!account && !!snap && (myRank < 0 || myRank >= 10);
	const originalPackage = ORIGINAL_PACKAGE_ID || PACKAGE_ID;
	const upgraded = originalPackage !== PACKAGE_ID;

	return (
		<section className="panel leaderboard" aria-labelledby="lb-title">
			<div className="panel-head">
				<h2 id="lb-title">Leaderboard</h2>
				<div className="seg" role="tablist" aria-label="Leaderboard game">
					{(GAME_IDS as GameKey[]).map((g) => (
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
			{arcade.isSuccess && (!blobId || (snap && rows.length === 0)) && (
				<p className="muted lb-empty">No saved runs in {GAME_NAMES[game]} yet. Save one to claim the top spot.</p>
			)}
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
			{showMe && (
				<p className="lb-you">
					{myBest !== undefined
						? `Your best: ${myBest.toLocaleString()}${myRank >= 0 ? ` (#${myRank + 1})` : ''}.`
						: 'You have no saved run in this game yet.'}
				</p>
			)}

			{snap && snap.plays > 0 && <Activity playsByDay={snap.playsByDay} />}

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
					<span className="net">{NETWORK}</span> · Package{' '}
					<a href={explorerObject(originalPackage)} target="_blank" rel="noreferrer">
						{shortAddress(originalPackage)}
					</a>
					{upgraded && (
						<>
							{' '}
							(upgraded, latest{' '}
							<a href={explorerObject(PACKAGE_ID)} target="_blank" rel="noreferrer">
								{shortAddress(PACKAGE_ID)}
							</a>
							)
						</>
					)}
				</p>
			</footer>
		</section>
	);
}
