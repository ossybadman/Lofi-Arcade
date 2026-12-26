import { GAME_ID } from '../../shared/games';
import { GAME_IDS, GAME_NAMES } from '../games/types';
import { TIER_NAMES, badgeArt, useBadges } from '../lib/badges';

const TIERS = TIER_NAMES.map((_, tier) => tier);

/** The three parts of a ring, clockwise from the top: Bronze, Silver, Gold. */
const ARCS = TIERS.map((tier) => {
	const at = (deg: number) => {
		const a = ((tier * 120 - 90 + deg) * Math.PI) / 180;
		return `${(36 + 32 * Math.cos(a)).toFixed(2)} ${(36 + 32 * Math.sin(a)).toFixed(2)}`;
	};
	return `M${at(9)}A32 32 0 0 1 ${at(111)}`;
});

/** One circle per game. The ring around it fills as the player earns Bronze, Silver and Gold. */
export function Badges({ player }: { player: string }) {
	const badges = useBadges(player);
	const games = GAME_IDS.map((id) => {
		const game = GAME_ID[id];
		return { id, game, earned: TIERS.filter((tier) => badges.data?.some((b) => b.game === game && b.tier === tier)) };
	});

	return (
		<section className="badges">
			<header>
				<h2>Your badges</h2>
				{badges.data && (
					<span>
						{games.reduce((n, g) => n + g.earned.length, 0)} of {games.length * TIERS.length}
					</span>
				)}
			</header>
			{badges.isError && <p>Your badges could not load. Open this again in a moment.</p>}
			<ul>
				{games.map(({ id, game, earned }) => (
					<li key={id} className={earned.length ? 'earned' : undefined}>
						<div
							className="badge-ring"
							role="img"
							aria-label={earned.length ? `${earned.map((tier) => TIER_NAMES[tier]).join(', ')} earned` : 'No badge yet'}
						>
							<svg viewBox="0 0 72 72">
								{ARCS.map((d, tier) => (
									<path key={d} d={d} className={earned.includes(tier) ? `on tier-${tier}` : undefined} />
								))}
							</svg>
							<BadgeArt game={game} tier={earned.at(-1)} />
						</div>
						{GAME_NAMES[id].replace(' ', '\n')}
					</li>
				))}
			</ul>
		</section>
	);
}

/** The round picture inside a badge, or an empty circle. */
export function BadgeArt({ game, tier }: { game: number; tier?: number }) {
	return <span className="badge-art">{tier !== undefined && <img src={badgeArt(game, tier)} alt="" />}</span>;
}
