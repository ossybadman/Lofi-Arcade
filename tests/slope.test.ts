import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawLofiTree, drawLow, drawSnowball, drawJumpPad, drawSnowman, drawSpeedIce, drawWhiteTree } from '../src/games/lofi-art.js';
import { COLORS } from '../src/games/draw.js';
import { AvalancheRun } from '../src/games/runner.js';
import type { Game } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';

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
function ride() {
	const game = new AvalancheRun({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635, 37);
	game.start();
	Object.assign(game, { objs: [], nextSpawn: Infinity });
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
		assert.equal(look(2), first, `${type} once he has used it`);
	}
});

test('the jump pad and the speed ice are plain: no arrows or anything else is painted on them', () => {
	const pad = drawn((c) => drawJumpPad(c, 0, 0));
	assert.deepEqual([pad.ovals.length, pad.shapes.length, pad.pens.length], [3, 0, 0], 'its shade, its side and its top');
	const ice = drawn((c) => drawSpeedIce(c, 0, 0));
	assert.equal(ice.shapes.filter(({ color }) => color === '#ffffff').length, 1, 'only the snow round it is white');
	assert.equal(ice.pens.length, 1, 'and the only line is its edge');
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
