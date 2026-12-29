import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CANOPY } from '../src/games/canopy.js';
import { BlizzardGlide } from '../src/games/glide.js';
import { PARTS } from '../src/games/lofi-parts.js';
import { keepOnly } from '../src/games/outfit.js';
import type { Game } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';
import { inside } from './spots.js';
import { yeti } from './yeti.js';

standInBrowser();
keepOnly(() => false);
const sfx = new Proxy({}, { get: () => () => undefined });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Open = Game & Record<string, any>;

/** A flight through open air, some seconds into the run: the cave is far away, and the player has taken hold and let go. */
function fly(hz = 60, t = 0) {
	const game = new BlizzardGlide({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635, 37);
	game.start();
	game.t = t;
	game.wallAt = () => ({ top: -9000, bot: 9000 });
	game.holding = true;
	run(game, 0.1, hz);
	game.holding = false;
	run(game, 0.9, hz);
	return game;
}
/** He is as lively in the slow first seconds as later on. */
const WHEN = [0, 30];
function run(game: Open, seconds: number, hz = 60) {
	for (let i = 0; i < Math.round(seconds * hz); i++) {
		game.items = [];
		game.update(1 / hz);
	}
}
type XY = [x: number, y: number];
/** Lofi and the lines of his canopy as the game shows them now, seen from the middle of the flight. */
function him(game: Open) {
	const paper = new Paper();
	game.draw(paper.getContext() as CanvasRenderingContext2D, 1, 1 / 60);
	const all = yeti(paper);
	assert.ok(all, 'he is there');
	const at = ([x, y]: XY): XY => [x - game.lx, y - game.y - (635 - 540) / 2];
	const cords = paper.pens.find(({ loops }) => loops.length === 10)!.loops.map(([hand, hem]) => [at(hand), hem] as const);
	const feet = all.feet.map(at), fists = all.fists.map(at);
	return { feet, fists, head: at(all.head), cords, paper, body: all.body.map(at) };
}
const far = ([a, b]: XY, [c, d]: XY) => Math.hypot(a - c, b - d);
const between = ([a, b]: XY[]): XY => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** How long he is from his hands to his feet, and how far his feet are behind them, seen from the side of the cave. */
const long = ({ feet, fists }: ReturnType<typeof him>) => far(between(feet), between(fists));
const behind = ({ feet, fists }: ReturnType<typeof him>) => between(fists)[0] - between(feet)[0];

test('he hangs from five lines in each hand, whatever the flight does', () => {
	const game = fly();
	for (const holding of [false, true, false, true, true, false]) {
		game.holding = holding;
		for (let i = 0; i < 4; i++) {
			run(game, 0.12);
			const { cords, fists, paper } = him(game);
			const order = paper.lines.map(([d]) => d);
			const its = order.indexOf(CANOPY.ink);
			assert.deepEqual(order.slice(its, its + 4), Object.values(CANOPY), 'all of the official canopy');
			assert.ok(its < order.indexOf(PARTS.head.ink), 'the canopy and its lines are behind him');
			assert.deepEqual([0, 1].map((side) => cords.filter(([hand]) => far(hand, fists[side]) < 3).length), [5, 5]);
			// every line ends on the hem of the canopy
			const [, [a, b, c, d, e, f]] = paper.stamps.find(([from]) => from === CANOPY.ink)!;
			for (const [, [x, y]] of cords) {
				const k = (a * d - b * c) * 20;
				const [u, v] = [(d * (x - e) - c * (y - f)) / k, (a * (y - f) - b * (x - e)) / k];
				assert.ok(inside(CANOPY.ink, u, v) && !inside(CANOPY.ink, u, v + 2), `a line ends at ${u}, ${v}`);
			}
		}
	}
});

test('holding, he pulls himself up and tucks his knees, and let go he hangs long again', () => {
	const game = fly();
	const falling = him(game);
	game.holding = true;
	run(game, 0.35);
	const climbing = him(game);
	assert.ok(long(climbing) < long(falling) - 5, `${long(falling)} and ${long(climbing)}`);
	assert.ok(climbing.head[1] - between(climbing.fists)[1] < falling.head[1] - between(falling.fists)[1] - 0.8, 'his head is closer to his hands');
	game.holding = false;
	run(game, 0.8);
	assert.ok(long(him(game)) > long(falling) - 2);
});

for (const t of WHEN) test(`in a dive his legs stream behind him, and in a climb they hang under him: ${t} seconds into the run`, () => {
	const game = fly(60, t);
	run(game, 1);
	const dive = behind(him(game));
	game.holding = true;
	run(game, 1.2);
	const climb = behind(him(game));
	assert.ok(dive > 18, `${dive}`);
	assert.ok(climb > 0 && climb < dive / 2, `${climb} and ${dive}`);
});

test('he hangs in a dive as he does later on, also while the flight is still slow', () => {
	const [early, late] = WHEN.map((t) => {
		const game = fly(60, t);
		run(game, 0.5);
		return behind(him(game));
	});
	assert.ok(Math.abs(early - late) < 1.5, `${early} and ${late}`);
});

for (const t of WHEN) test(`he is never stiff: his feet follow his body, and swing on after it: ${t} seconds into the run`, () => {
	const game = fly(60, t);
	run(game, 1);
	game.holding = true;
	const film = Array.from({ length: 150 }, () => (run(game, 1 / 60), him(game)));
	const feet = film.map(behind);
	const end = feet.at(-1)!;
	assert.ok(feet.some((x) => x < end - 1.5), `they swing past where they come to rest: ${Math.min(...feet)}, ${end}`);
	// one moment is never far from the next, so nothing jumps
	for (const [i, now] of film.entries()) if (i) for (const part of [0, 1]) assert.ok(far(now.feet[part], film[i - 1].feet[part]) < 4, `moment ${i}`);
	const shape = ({ body, head }: ReturnType<typeof him>) => body.map((p) => far(p, head));
	const change = Math.max(...film.flatMap((now) => shape(film[0]).map((d, i) => Math.abs(d - shape(now)[i]))));
	assert.ok(change > 4, `his body itself bends: ${change}`);
});

test('near the roof the canopy slips behind the ice, and he never does', () => {
	const { paper } = him(fly());
	// both walls of the cave are painted as boxes that begin just above the window
	const walls = paper.boxes.flatMap(([, y], i) => (y === (540 - 635) / 2 - 10 ? [i] : []));
	assert.ok(walls.length >= 2);
	const under = (ink: string) => paper.lines.find(([d]) => d === ink)![3];
	assert.ok(under(CANOPY.ink) <= walls[0], 'the canopy is painted before the ice');
	assert.ok(under(PARTS.head.ink) > walls.at(-1)!, 'he is painted after it');
});

test('he moves the same on a slow screen as on a quick one', () => {
	const [slow, quick] = [30, 120].map((hz) => {
		const game = fly(hz);
		game.holding = true;
		run(game, 0.4, hz);
		return him(game);
	});
	for (const i of [0, 1]) assert.ok(far(slow.feet[i], quick.feet[i]) < 3, `${slow.feet[i]} and ${quick.feet[i]}`);
});
