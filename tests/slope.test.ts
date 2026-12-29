import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawLofiTree, drawLow, drawSnowball, drawJumpPad, drawSnowman, drawSpeedIce, drawWhiteTree } from '../src/games/lofi-art.js';
import { COLORS } from '../src/games/draw.js';
import { AvalancheRun } from '../src/games/runner.js';
import type { Game } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';

/** The shade of the powder that comes off a jump pad. */
const SHADED = 'rgba(104,146,204,.5)';

standInBrowser();
const sfx = new Proxy({}, { get: () => () => undefined });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Open = Game & Record<string, any>;
type C = CanvasRenderingContext2D;

const drawn = (paint: (c: C) => void) => {
	const paper = new Paper();
	paint(paper.getContext() as C);
	return paper;
};
/** How far something reaches: left, top, right and bottom. */
const reach = (paper: Paper) => {
	const all = [...paper.pens.flatMap(({ loops }) => loops.flat()), ...paper.ovals.flatMap(([x, y, r]) => [[x - r, y], [x + r, y]])];
	return [Math.min(...all.map(([x]) => x)), Math.min(...all.map(([, y]) => y)), Math.max(...all.map(([x]) => x)), Math.max(...all.map(([, y]) => y))];
};
/** How wide something with these lines is. */
const wide = (loops: readonly (readonly (readonly number[])[])[]) => Math.max(...loops.flat().map(([x]) => x)) - Math.min(...loops.flat().map(([x]) => x));
/** Whether a place lies inside a closed line. */
const within = (edge: readonly (readonly number[])[], x: number, y: number) =>
	edge.reduce((odd, [ax, ay], i) => {
		const [bx, by] = edge[(i + 1) % edge.length];
		return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd;
	}, false);
/** The line drawn with a pen that goes round the most room: the edge of a thing. */
const edgeOf = ({ pens }: Paper) => {
	const room = (loops: (typeof pens)[number]['loops']) => wide(loops) * wide(loops.map((loop) => loop.map(([x, y]) => [y, x])));
	const [first, ...others] = pens.reduce((most, pen) => (room(pen.loops) > room(most.loops) ? pen : most)).loops[0];
	// it ends where it began, and that place counts once
	return [first, ...others.filter(([x, y]) => Math.hypot(x - first[0], y - first[1]) > 0.01)];
};
function ride() {
	const game = new AvalancheRun({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635, 37);
	game.start();
	Object.assign(game, { objs: [], strew() {} });
	for (let i = 0; i < 60; i++) game.update(1 / 60);
	return game;
}
/** The same thing at every place in the row that a run can pick from. */
const LOOKS = Array.from({ length: 40 }, (_, i) => i / 40);

test('everything in his way stands in the room the slope keeps free for it', () => {
	const game = ride();
	const things: [string, (c: C) => void][] = [
		['tree', (c) => drawLofiTree(c, 0, 0, 1)],
		['tree', (c) => drawWhiteTree(c, 0, 0, 1)],
		['tree', (c) => drawSnowman(c, 0, 0, 1)],
		...[0.1, 0.5, 0.9].map((look): [string, (c: C) => void] => ['rock', (c) => drawLow(c, 0, 0, 1, look)]),
		['ramp', (c) => drawJumpPad(c, 0, 0)],
		['ice', (c) => drawSpeedIce(c, 0, 0)],
	];
	for (const [type, paint] of things) {
		const [l, t, r, b] = reach(drawn(paint));
		const [L, T, R, B] = game.box(type, 0, 0, 1);
		assert.ok(l > L - 10 && t > T - 10 && r < R + 10 && b < B + 10, `${type}: ${[l, t, r, b].map(Math.round)} in ${[L, T, R, B]}`);
		// and what he can run into is not much smaller than what he sees
		assert.ok(r - l > (R - L) * 0.6, `${type}: ${Math.round(r - l)} wide`);
	}
});

test('three kinds of tall things and three kinds of low ones are in his way', () => {
	const game = ride();
	for (const type of ['tree', 'rock']) {
		const kinds = new Set(LOOKS.map((rot) => drawn((c) => game.drawObjBody(c, { type, x: 0, y: 0, s: 1, vx: 0, rot }, 0)).colors.join()));
		assert.equal(kinds.size, 3, type);
	}
});

test('a pine drops its snow when he runs into it', () => {
	const white = (hit: boolean) => drawn((c) => drawLofiTree(c, 0, 0, 1, hit)).shapes.filter(({ color }) => color === '#ffffff').length;
	assert.ok(white(false) > 3);
	assert.ok(white(true) < 2, 'only the snow at its foot is left');
});

test('no little circles fly about him: on his skis, in a turn, on speed ice, after a jump, and when he runs into something', () => {
	const rides: Record<string, (game: Open) => void> = {
		'straight down': () => {},
		'a turn': (game) => game.keyDown('ArrowRight'),
		'speed ice': (game) => (game.boost = 2),
		'a jump': (game) => Object.assign(game, { air: 0.5, airMax: 0.5 }),
		...Object.fromEntries(LOOKS.map((rot) => [`something tall, ${rot}`, (game: Open) => (game.objs = [{ type: 'tree', x: game.px + 6, y: game.py + 4, s: 1, vx: 0, rot }])])),
		'a rolling snowball': (game) => (game.objs = [{ type: 'roller', x: game.px + 6, y: game.py + 4, s: 1, vx: 0, rot: 0 }]),
	};
	for (const [name, start] of Object.entries(rides)) {
		const game = ride();
		start(game);
		for (let i = 0; i < (name.includes('tall') ? 20 : 100); i++) {
			game.update(1 / 60);
			// what he ran into is not part of this
			game.objs = i ? [] : game.objs;
			if (i) assert.deepEqual(drawn((c) => game.draw(c, 1, 1 / 60)).dots, [], `${name}, picture ${i}`);
		}
	}
});

test('a snowman bursts into powder when he runs into it, and costs him what a pine does', () => {
	const after = LOOKS.map((rot) => {
		const game = ride();
		const o = { type: 'tree', x: game.px + 6, y: game.py + 4, s: 1, vx: 0, rot };
		game.objs = [o];
		const [gap, speed] = [game.gap, game.speed];
		game.update(1 / 60);
		assert.ok(game.stumble > 0, 'he runs into it');
		return { apart: !!(o as { gone?: boolean }).gone, powder: game.parts.length, cost: [(gap - game.gap).toFixed(1), (speed - game.speed).toFixed(0)].join() };
	});
	const men = after.filter(({ apart }) => apart);
	assert.ok(men.length > 3 && men.length < 12, `${men.length} of ${after.length} are snowmen`);
	assert.ok(men.every(({ powder }) => powder > 14));
	assert.equal(new Set(after.map(({ cost }) => cost)).size, 1, 'the same for both');
});

test('the jump pad and the speed ice lie still, before he goes over them and after', () => {
	const game = ride();
	for (const type of ['ramp', 'ice']) {
		const o: Record<string, unknown> = { type, x: 0, y: 0, s: 1, vx: 0, rot: 0 };
		const look = (t: number) => {
			const { shapes, pens, ovals } = drawn((c) => game.drawObjBody(c, o, t));
			return JSON.stringify([shapes, pens, ovals]);
		};
		const first = look(0);
		for (const t of [0.1, 0.37, 1.9]) assert.equal(look(t), first, `${type} at ${t}`);
		Object.assign(o, { x: game.px, y: game.py + 2 });
		game.objs = [o];
		game.update(1 / 60);
		assert.equal(o.used, true, 'he went over it');
		Object.assign(o, { x: 0, y: 0 });
		// of the pad only the snow is gone then
		const after = type === 'ice' ? first : JSON.stringify((({ shapes, pens, ovals }) => [shapes, pens, ovals])(drawn((c) => drawJumpPad(c, 0, 0, true))));
		for (const t of [2, 2.4]) assert.equal(look(t), after, `${type} once he has used it, at ${t}`);
	}
});

test('the jump pad is a pillow: four corners, a target in its middle, and snow on its far side', () => {
	const pillow = drawn((c) => drawJumpPad(c, 0, 0));
	const edge = edgeOf(pillow);
	// a corner is where its line turns sharply
	const turns = edge.map(([x, y], i) => {
		const [[px, py], [nx, ny]] = [edge.at(i - 1)!, edge[(i + 1) % edge.length]];
		const by = Math.abs(Math.atan2(ny - y, nx - x) - Math.atan2(y - py, x - px));
		return Math.min(by, Math.PI * 2 - by);
	});
	assert.equal(turns.filter((by) => by > 0.9).length, 4, 'corners');
	// white and blue in turn round one middle, all of it on the pillow and where he takes off
	const [x, y, rx] = pillow.ovals.at(-1)!;
	const rings = pillow.ovals.filter((o) => o[0] === x && o[1] === y);
	assert.equal(rings.length, 4, 'white, blue, white, blue');
	assert.ok(rings.every((ring, i) => !i || ring[2] < rings[i - 1][2]), 'one inside the other');
	assert.ok(rx < 6 && Math.abs(x) < 3 && Math.abs(y) < 14, `its middle is at ${x}, ${y}`);
	const [, , out, up] = rings[0];
	for (let a = 0; a < 6.3; a += 0.3) assert.ok(within(edge, x + Math.cos(a) * out, y + Math.sin(a) * up), 'no ring hangs over its edge');
	assert.equal(patches(pillow).length, 1, 'one patch of snow, on the right behind the target');
	for (const color of pillow.colors.filter((c) => /^#/.test(String(c)))) {
		const [r, g, b] = [1, 3, 5].map((i) => parseInt(String(color).slice(i, i + 2), 16));
		assert.ok(b >= g && g >= r, `${color} is a blue or white, as our theme is`);
	}
});
/** The snow that lies on the far side of the pillow. */
const patches = (pillow: Paper) => pillow.pens.map(({ loops }) => loops[0]).filter((loop) => loop.every(([px, py]) => px > 5 && py < -5) && Math.min(...loop.map(([, py]) => py)) < -18);

test('he touches the jump pad: its snow comes off in a puff, as on the pines, and a word says so', () => {
	const game = ride();
	const pad = { type: 'ramp', x: game.px + 8, y: game.py + 6, s: 1, vx: 0, rot: 0 };
	Object.assign(game, { objs: [pad], parts: [] });
	const paint = () => drawn((c) => game.drawObjBody(c, { ...pad, x: 0, y: 0 }, 1));
	assert.equal(patches(paint()).length, 1, 'snow lies on it');
	game.update(1 / 60);
	assert.ok(game.air > 0, 'he flies');
	assert.deepEqual(game.texts.map(({ txt }: { txt: string }) => txt), ['Jump!']);
	assert.equal(patches(paint()).length, 0, 'and its snow is gone');
	assert.ok(game.parts.length >= 10, `${game.parts.length} bits of powder`);
	const [xs, ys] = [() => game.parts.map(({ x }: { x: number }) => x - pad.x), () => game.parts.map(({ y }: { y: number }) => y - pad.y)];
	assert.ok([...xs(), ...ys()].every((far) => Math.abs(far) < 30), 'from the pad');
	// it spreads out all round the pad and stays with it while the slope goes by, and one sees it on white snow
	for (let i = 0; i < 15; i++) game.update(1 / 60);
	assert.ok(Math.min(...xs()) < -35 && Math.max(...xs()) > 35, `${xs().map(Math.round)}`);
	assert.ok(Math.abs(ys().reduce((sum: number, y: number) => sum + y, 0) / game.parts.length) < 25, `${ys().map(Math.round)}`);
	const seen = drawn((c) => game.draw(c, 1, 0));
	assert.ok(seen.stops.includes(SHADED), 'with a shade of its own');
	assert.ok(game.parts.every(({ max }: { max: number }) => max < 0.75), 'and is gone soon');
});

test('the boost is a frozen puddle: bays all round its edge, snow round it, and no crack in the ice', () => {
	const puddle = drawn((c) => drawSpeedIce(c, 0, 0));
	const edge = edgeOf(puddle);
	const far = edge.map(([x, y]) => Math.hypot(x, y * 2.2));
	const bays = far.filter((d, i) => d > far.at(i - 1)! && d >= far[(i + 1) % far.length]).length;
	assert.ok(bays >= 5, `${bays} bays`);
	// he gets the boost where he sees ice
	assert.ok(edge.every(([x]) => Math.abs(x) < 36));
	const snow = puddle.shapes.filter(({ color, loops }) => color === '#ffffff' && wide(loops) > wide([edge]));
	assert.equal(snow.length, 1, 'one rim of snow');
	assert.equal(puddle.pens.length, 1, 'the only line is its edge');
});

test('nothing rushes past him on speed ice', () => {
	const blue = (boost: number) => {
		const game = ride();
		Object.assign(game, { boost });
		game.update(1 / 60);
		return drawn((c) => game.draw(c, 1, 1 / 60)).shapes.filter(({ color }) => color === COLORS.lofi).length;
	};
	assert.equal(blue(1), blue(0));
});

test('a snowball is round, turns the way it rolls, and leaves a groove behind it', () => {
	const ball = (rot: number, dir: number) => drawn((c) => drawSnowball(c, 0, 0, 17, rot, dir));
	const edge = ball(0, 1).pens.at(-1)!.loops[0].map(([x, y]) => Math.hypot(x, y + 17));
	assert.ok(Math.max(...edge) < 17 * 1.09 && Math.min(...edge) > 16.9, `${Math.min(...edge)} to ${Math.max(...edge)}`);
	for (const dir of [1, -1]) {
		const xs = ball(0, dir).shapes[0].loops.flat().map(([x]) => x * -dir);
		assert.ok(Math.max(...xs) > 60 && Math.min(...xs) > -1, 'behind it, never in front');
	}
});
