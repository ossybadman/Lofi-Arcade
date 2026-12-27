import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAINT } from '../src/games/lofi.js';
import { keepOnly } from '../src/games/outfit.js';
import { AvalancheRun } from '../src/games/runner.js';
import { DROP, drawBroken, drawShield } from '../src/games/shield.js';
import { DROPLET_D } from '../src/games/sui-coin.js';
import type { Game } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';
import { yeti } from './yeti.js';

standInBrowser();
keepOnly(() => false);
const sfx = new Proxy({}, { get: () => () => undefined });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Open = Game & Record<string, any>;

const run = (game: Open, seconds: number) => {
	for (let i = 0; i < Math.round(seconds * 60); i++) game.update(1 / 60);
};
/** A run on an empty slope, once he rides steadily. */
function ride(set: object = {}) {
	const game = new AvalancheRun({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635, 37);
	game.start();
	Object.assign(game, { objs: [], nextSpawn: Infinity, ...set });
	run(game, 1);
	return game;
}
/** Lofi, and every Sui drop the game shows now: how tall it is, where its middle is, and how far it is turned. All seen from the spot he skis on. */
function look(game: Open) {
	const paper = new Paper();
	game.draw(paper.getContext() as CanvasRenderingContext2D, 1, 1 / 60);
	const x0 = game.px + (game.vw / 2 - game.camX);
	const drops = paper.stamps.filter(([d]) => d === DROP).map(([, [a, b, c, d, e, f]]) => ({
		tall: 1000 * Math.hypot(c, d),
		x: a * 391 + c * 500 + e - x0,
		y: b * 391 + d * 500 + f - game.py,
		turn: Math.atan2(b, a),
	}));
	const all = yeti(paper);
	assert.ok(all);
	const at = ([x, y]: [number, number]): [number, number] => [x - x0, y - game.py];
	return { drops, face: at(all.head), fists: all.fists.map(at), poles: all.poles.map(({ top, tip }) => ({ top: at(top), tip: at(tip) })) };
}
/** The one he holds. It is drawn twice, its thick side and its face. */
function held(game: Open) {
	const { drops, ...him } = look(game);
	assert.equal(drops.length, 2, 'its side and its face');
	return { ...him, drop: drops[1] };
}

test('he holds the shield, a small Sui drop, in the hand at our right', () => {
	assert.equal(look(ride()).drops.length, 0, 'no shield, no drop');
	const { drop, fists, face } = held(ride({ shield: true }));
	assert.ok(drop.tall > 20 && drop.tall < 27, `${drop.tall.toFixed(1)} tall`);
	const far = Math.hypot(drop.x - fists[1][0], drop.y - fists[1][1]);
	assert.ok(far < drop.tall * 0.4, `${far.toFixed(1)} from his fist`);
	assert.ok(Math.hypot(drop.x - face[0], drop.y - face[1]) > drop.tall / 2 + 9, 'his face is free');
});

test('there is no pole in the hand that holds the shield, and he has it back when the shield is gone', () => {
	const game = ride({ shield: true });
	const { poles, fists } = held(game);
	assert.equal(poles.length, 1);
	assert.ok(Math.hypot(poles[0].top[0] - fists[0][0], poles[0].top[1] - fists[0][1]) < 8, 'the other hand keeps its pole');
	game.shield = false;
	assert.equal(look(game).poles.length, 2);
});

test('he keeps it in his hand however he moves, and never in front of his face', () => {
	const moves: Record<string, (game: Open) => void> = {
		left: (game) => game.keyDown('ArrowLeft'),
		right: (game) => game.keyDown('ArrowRight'),
		boost: (game) => (game.boost = 2),
		jump: (game) => Object.assign(game, { air: 1, airMax: 1 }),
	};
	for (const [name, start] of Object.entries(moves)) {
		const game = ride({ shield: true });
		start(game);
		for (let i = 0; i < 75; i++) {
			run(game, 1 / 60);
			const { drop, fists, face, poles } = held(game);
			const far = Math.hypot(drop.x - fists[1][0], drop.y - fists[1][1]);
			assert.ok(far < drop.tall * 0.45, `${name}: ${far.toFixed(1)} from his fist`);
			assert.ok(Math.hypot(drop.x - face[0], drop.y - face[1]) > drop.tall / 2 + 5, `${name}: over his face`);
			assert.ok(Math.abs(drop.turn) < 0.6, `${name}: turned ${drop.turn.toFixed(2)}`);
			assert.equal(poles.length, 1);
		}
	}
});

test('it is made like the coin over his head, whole and in pieces: the same colors, and the white Sui drop in the middle', () => {
	const c = (paper: Paper) => paper.getContext() as CanvasRenderingContext2D;
	const [whole, broken] = [new Paper(), new Paper()];
	drawShield(c(whole), 0, 0, 100);
	drawBroken(c(broken), 0, 0, 100, 0);
	for (const paper of [whole, broken]) {
		const used = new Set([...paper.colors, ...paper.strokes.map(([, , , color]) => color)]);
		assert.deepEqual([...used].sort(), [PAINT.ink, PAINT.rim, PAINT.coin, PAINT.dim, PAINT.drop].sort());
		const [, [a, , , d, e, f]] = paper.stamps.find(([from]) => from === DROPLET_D)!;
		assert.ok(Math.abs(d * 1000 - 60) < 6, `the drop is ${(d * 1000).toFixed(0)} percent as tall`);
		assert.ok(Math.abs(e + 391.2 * a) < 1 && Math.abs(f + 500 * d - 5) < 5, 'and in the middle');
	}
	// its shape is the one it had: the outline of the Sui drop, and its side a little to the left
	const [[side], [face]] = whole.stamps.filter(([from]) => from === DROP).map(([, by]) => [by]);
	assert.deepEqual([face[3], side[3]], [0.1, 0.1]);
	assert.ok(side[4] < face[4]);
});

test('it lies on the slope as the same small drop, and skiing over it puts it in his hand', () => {
	const game = ride();
	game.objs = [{ type: 'shield', x: game.px, y: game.py + 60, s: 1, vx: 0, rot: 0 }];
	const [, small, ...more] = look(game).drops;
	assert.ok(small.tall > 20 && small.tall < 32 && small.turn === 0 && !more.length, `${small.tall} tall`);
	run(game, 0.5);
	assert.equal(game.shield, true);
	held(game);
});

test('on the slope there is only the shield, with nothing round it', () => {
	const game = ride();
	const paper = new Paper();
	game.drawObjBody(paper.getContext(), { type: 'shield', x: 0, y: 0, s: 1, vx: 0, rot: 0 }, 1);
	assert.deepEqual([paper.ovals.length, paper.boxes.length], [0, 0]);
	const [left, right, top, bottom] = paper.reach();
	assert.ok(right - left < 80 && bottom - top < 80, 'the light on it stays on it');
});

test('one hit breaks it: its pieces fly apart from his hand and are gone, and nothing happens to him', () => {
	const game = ride({ shield: true, gap: 170, parts: [] });
	const { speed } = game;
	const { drop } = held(game);
	game.objs = [{ type: 'tree', x: game.px + 4, y: game.py + 2, s: 1, vx: 0, rot: 0 }];
	game.update(1 / 60);
	assert.equal(game.shield, false);
	assert.deepEqual([game.gap, game.stumble], [170, 0]);
	assert.ok(game.speed >= speed);
	assert.ok(game.parts.length >= 10, 'the puff');
	const film = Array.from({ length: 60 }, () => {
		const { drops } = look(game);
		run(game, 1 / 60);
		return drops;
	});
	const [first] = film;
	assert.ok(first.length >= 6, `${first.length} pieces`);
	for (const { x, y } of first) assert.ok(Math.hypot(x - drop.x, y - drop.y) < 12, 'it breaks where it was');
	const wide = (pieces: typeof first) => Math.max(...pieces.map(({ x }) => x)) - Math.min(...pieces.map(({ x }) => x));
	assert.ok(wide(film[12]) > wide(first) + 25, 'they fly apart');
	assert.ok(new Set(film[12].map(({ turn }) => turn.toFixed(2))).size > 1, 'and turn, some one way and some the other');
	assert.equal(film.at(-1)!.length, 0, 'and are gone');
	assert.ok(film.findIndex((pieces) => !pieces.length) > 24, 'not at once');
});
