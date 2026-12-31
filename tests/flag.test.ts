import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAG_POLE } from '../src/games/flag.js';
import { BlizzardGlide } from '../src/games/glide.js';
import { IcebergHop } from '../src/games/hop.js';
import { AvalancheRun } from '../src/games/runner.js';
import { bestMove, SlipperySlope } from '../src/games/slide.js';
import { SnowballStack } from '../src/games/stack.js';
import { GAME_IDS, GAME_NAMES, type Game, type GameId } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';

const GAMES = { runner: AvalancheRun, stack: SnowballStack, hop: IcebergHop, slide: SlipperySlope, glide: BlizzardGlide };
/** The view in logical pixels, and how far up its bottom edge the footer's words reach. */
const COMPUTER = [1130, 635, 37] as const;
const PHONE = [423, 916, 46] as const;
const KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Inside = any;

/** Plays each game well enough to go past its best, with nothing going wrong on the way. */
const PLAY: Record<GameId, (g: Inside, frame: number) => void> = {
	runner: (g) => (g.inv = 9),
	glide: (g) => {
		const { top, bot } = g.wallAt(g.dist + g.lx);
		Object.assign(g, { y: (top + bot) / 2, hitsSpike: () => false });
		g.vy.at = 0;
	},
	hop: (g, frame) => {
		if (frame % 40) return;
		const next = g.floes.find((f: { id: number }) => f.id === g.cur + 1);
		g.lx = next.x + next.w * 0.3;
		g.land();
	},
	stack: (g) => {
		if (g.drop) return;
		// a little off the middle, now this side and now that
		g.phase = g.balls.length % 2 ? 0.08 : -0.08;
		g.keyDown(' ');
	},
	slide: (g) => {
		if (!g.anim) g.keyDown(KEYS[bestMove(g.p, g.x, g.y, g.mask)!.dir]);
	},
};
const scoreOf = (g: Inside): number => (g.id === 'runner' ? g.score() : g.id === 'glide' ? g.meters() : g.score);

/** Plays for a while. Tells the scores at which the flag was on show, and the one when it was gone. */
function play(id: GameId, best: number, view: readonly [number, number, number] = COMPUTER, seconds = 40) {
	standInBrowser();
	const seen: number[] = [];
	let gone = 0;
	const sfx = new Proxy({}, { get: () => () => undefined });
	const game: Game = new GAMES[id]({ sfx, onOver() {} } as never);
	game.resize(...view);
	game.best = best;
	game.start();
	for (let i = 0; i < 60 * seconds; i++) {
		PLAY[id](game, i);
		game.update(1 / 60);
		// a fallen tower takes the view back down past the flag: that is after the run
		if (i % 5 || game.state !== 'play') continue;
		const paper = new Paper();
		game.draw(paper.getContext() as never, i / 60, 1 / 60);
		if (paper.colors.includes(FLAG_POLE)) seen.push(scoreOf(game));
		else if (seen.length) gone ||= scoreOf(game);
	}
	return { seen, gone, game: game as Inside };
}

/** A best that the first half minute goes past. */
const BEST: Record<GameId, number> = { runner: 150, glide: 90, hop: 14, stack: 12, slide: 15 };

for (const id of GAME_IDS) {
	test(`${GAME_NAMES[id]}: no flag while there is no best yet, or while it is far away`, () => {
		for (const best of [0, 9000]) assert.deepEqual(play(id, best, COMPUTER, 15).seen, [], `best ${best}`);
	});

	test(`${GAME_NAMES[id]}: the flag stands where the best run ended, and is gone a little after Lofi has passed it`, () => {
		for (const [view, best] of [[COMPUTER, BEST[id]], [PHONE, BEST[id]], [COMPUTER, 2]] as const) {
			const { seen, gone, game } = play(id, best, view);
			const last = seen[seen.length - 1];
			const said = `best ${best}, ${view[0]} wide: flag from ${seen[0]} to ${last}, gone at ${gone}, run to ${scoreOf(game)}`;
			// in Slippery Slope it stands at the door, and behind that door is the next puzzle
			assert.ok((id === 'slide' ? gone : last) >= best && last < scoreOf(game), said);
			// a big jump is worth 50 points at once, and a bottle 5: they can carry him past his best before the flag is in sight
			const atOnce = id === 'runner' ? 50 : id === 'hop' ? 5 : 0;
			if (best > 2) assert.ok(seen[0] <= best + atOnce && seen[0] > 0 && gone >= last, said);
		}
	});
}

test('Snowball Stack: the best flag is not drawn cut off at the top of a phone', () => {
	standInBrowser();
	const sfx = new Proxy({}, { get: () => () => undefined });
	const drawn = (best: number) => {
		const game = new SnowballStack({ sfx, onOver() {} } as never);
		game.resize(...PHONE);
		game.best = best;
		game.start();
		for (let i = 0; i < 90; i++) game.update(1 / 60);
		const paper = new Paper();
		game.draw(paper.getContext() as never, 1.5, 1 / 60);
		return paper.colors.includes(FLAG_POLE);
	};
	// a best of 8 puts the flag across the top edge of this phone view: the cloth would be cut off
	assert.equal(drawn(8), false);
	// a lower best leaves the whole flag on screen from the start
	assert.equal(drawn(6), true);
});

test('Avalanche Run: nothing to crash into stands by the flag', () => {
	for (let run = 0; run < 6; run++) {
		const { game } = play('runner', 150, run % 2 ? PHONE : COMPUTER, 1);
		for (let i = 0; i < 60 * 30 && !game.objs.some((o: { type: string }) => o.type === 'flag'); i++) {
			game.inv = 9;
			game.update(1 / 60);
		}
		for (let i = 0; i < 40; i++) {
			const flag = game.objs.find((o: { type: string }) => o.type === 'flag');
			assert.ok(flag, 'the flag is on its way');
			for (const o of game.objs) if (o.type !== 'flag') assert.ok(Math.abs(o.y - flag.y) > 50 || Math.abs(o.x - flag.x) > 100, `${o.type} ${Math.round(o.x - flag.x)}, ${Math.round(o.y - flag.y)} from the flag`);
			game.inv = 9;
			game.update(1 / 60);
		}
	}
});

test('Blizzard Glide: no icicle grows by the flag', () => {
	for (const best of [3, 60, 200]) {
		const { game } = play('glide', best, COMPUTER, 0);
		const flag = best * 10 + COMPUTER[0] / 2;
		for (let i = 0; i < 60 * 20; i++) {
			PLAY.glide(game, i);
			game.update(1 / 60);
			for (const it of game.items) assert.ok(Math.abs(it.x + game.traveled - flag) > 100, `icicle ${Math.round(it.x + game.traveled - flag)} from the flag`);
		}
	}
});

test('Iceberg Hop: the ice with the flag is whole and still', () => {
	for (let run = 0; run < 30; run++) {
		const { game } = play('hop', 40, COMPUTER, 0);
		for (let i = 0; i < 60 * 60 && game.flagId === null; i++) {
			PLAY.hop(game, i);
			game.update(1 / 60);
		}
		const floe = game.floes.find((f: { id: number }) => f.id === game.flagId);
		assert.ok(floe && !floe.cracked && !floe.drift);
	}
});
