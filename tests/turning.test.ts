/** A phone is turned or a window is pulled wider, on the menu, in a run, while it is paused and behind the end screen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IcebergHop } from '../src/games/hop.js';
import { AvalancheRun } from '../src/games/runner.js';
import type { Game } from '../src/games/types.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Open = Game & Record<string, any>;
type View = readonly [w: number, h: number, foot: number];

const PHONE: View = [423, 918, 46];
const SIDEWAYS: View = [1377, 635, 37];
const COMPUTER: View = [1130, 635, 37];
const WIDE: View = [1480, 635, 37];
const WIDEST: View = [2260, 635, 37];
const TURNS = [[PHONE, SIDEWAYS], [SIDEWAYS, PHONE]] as const;

const sfx = new Proxy({}, { get: () => () => undefined });
function open(Kind: new (host: never) => Game, view: View) {
	const game = new Kind({ sfx, onOver() {} } as never) as Open;
	game.resize(...view);
	return game;
}
const go = (game: Open, seconds: number) => {
	for (let i = 0; i < seconds * 60; i++) game.update(1 / 60);
};
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.01, `${what}: ${a} instead of ${b}`);

// ---------- Iceberg Hop ----------

/** He lands on the ice so many further on, a little off its middle. */
function hop(game: Open, far: number) {
	const ice = game.floes.find((f: { id: number }) => f.id === game.cur + far);
	Object.assign(ice, { cracked: false, drift: 0, x: ice.baseX, bottle: null });
	game.lx = ice.x + 6;
	game.land();
}
const MOMENTS: Record<string, (game: Open) => void> = {
	'on the menu': () => {},
	'at the start of a run': (game) => (game.start(), go(game, 0.5)),
	'as he gathers strength': (game) => (game.start(), go(game, 0.5), game.press(), go(game, 0.4)),
	'high in the air': (game) => (game.start(), go(game, 0.5), game.press(), go(game, 0.4), game.release(), go(game, 0.3)),
	'with words over him': (game) => (game.start(), go(game, 0.5), hop(game, 1), go(game, 0.1)),
	'far out': (game) => {
		game.start();
		for (let i = 0; i < 25; i++) go(game, 0.7), hop(game, 1);
		go(game, 2);
	},
	'as he goes under': (game) => (game.start(), go(game, 0.5), game.fall('Splash!'), go(game, 0.5)),
	'behind the end screen': (game) => (game.start(), go(game, 0.5), game.fall('Splash!'), go(game, 3)),
};

test('Iceberg Hop: when the phone is turned, Lofi stays on his ice, and in the window', () => {
	for (const [from, to] of TURNS) for (const [when, get] of Object.entries(MOMENTS)) {
		const game = open(IcebergHop, from);
		get(game);
		const over = () => [game.ly, ...game.texts.map(({ y }: { y: number }) => y), game.jump?.y0 ?? 0].map((y) => y && game.sea - y);
		const before = over();
		const [cur, score] = [game.cur, game.score];
		game.resize(...to);
		over().forEach((high, i) => near(high, before[i], `${when}, how high over the sea`));
		const x = game.lx - game.camX;
		assert.ok(x > 40 && x < to[0] - 40, `${when} he is ${x.toFixed()} from the left in a window of ${to[0]}`);
		assert.deepEqual([game.cur, game.score], [cur, score]);
	}
});

test('Iceberg Hop: there is ice from edge to edge, however wide the window is or becomes', () => {
	const edges = (game: Open) => [Math.min(...game.floes.map((f: { baseX: number; w: number }) => f.baseX - f.w / 2)), Math.max(...game.floes.map((f: { baseX: number; w: number }) => f.baseX + f.w / 2))].map((x) => x - game.camX);
	for (const view of [PHONE, COMPUTER, SIDEWAYS, WIDE, WIDEST]) {
		assert.ok(edges(open(IcebergHop, view))[1] > view[0], `on the menu of a window of ${view[0]}`);
		for (const [when, get] of Object.entries(MOMENTS)) {
			const game = open(IcebergHop, PHONE);
			get(game);
			game.resize(...view);
			const [left, right] = edges(game);
			assert.ok(right > view[0], `${when} the ice ends at ${right.toFixed()} in a window of ${view[0]}`);
			assert.ok(left < 200, `${when} the ice begins at ${left.toFixed()} in a window of ${view[0]}`);
		}
	}
});

test('Iceberg Hop: a best that is in sight already has its flag on the right ice, in every window', () => {
	for (const view of [PHONE, COMPUTER, WIDE, WIDEST]) for (const best of [1, 3, 7, 9]) {
		const game = open(IcebergHop, view);
		game.best = best;
		game.start();
		go(game, 0.1);
		const wanted = game.floes.find((f: { id: number }) => f.id === best + 1);
		if (wanted && wanted.baseX < view[0]) assert.equal(game.flagId, best + 1, `a best of ${best} in a window of ${view[0]}`);
	}
});

// ---------- Avalanche Run ----------

const RIDES: Record<string, (game: Open) => void> = {
	'on the menu': () => {},
	'in a run': (game) => (game.start(), go(game, 5)),
};

test('Avalanche Run: when the phone is turned, the slope stays where it is around him', () => {
	for (const [from, to] of TURNS) for (const [when, get] of Object.entries(RIDES)) {
		const game = open(AvalancheRun, from);
		get(game);
		game.say('Boost!', '#ffffff');
		game.burst(game.px, game.py, '#ffffff', 5);
		game.broken = { x: game.px, y: game.py - 30, t: 0 };
		const all = [...game.objs, ...game.trail, ...game.parts, ...game.texts, game.broken];
		const before = all.map((it) => it.y - game.py);
		game.resize(...to);
		all.forEach((it, i) => near(it.y - game.py, before[i], `${when}, a ${it.type ?? 'thing'}`));
	}
});

test('Avalanche Run: a wider window has trees out to both edges, and turning it back and forth never piles up more', () => {
	/** how many things stand in the view, left and right of the part a phone shows */
	const count = (game: Open) => {
		const side = (way: number) => game.objs.filter((o: { x: number; y: number }) => (o.x - game.camX) * way > 260 && (o.x - game.camX) * way < SIDEWAYS[0] / 2 + 40 && o.y > game.py + 60).length;
		return [side(-1), side(1)];
	};
	const mean = (make: () => Open) => {
		const sum = [0, 0];
		for (let i = 0; i < 60; i++) count(make()).forEach((n, side) => (sum[side] += n / 60));
		return sum;
	};
	const fresh = mean(() => open(AvalancheRun, SIDEWAYS));
	assert.ok(Math.min(...fresh) > 2, `${fresh}`);
	const turned = mean(() => {
		const game = open(AvalancheRun, PHONE);
		game.resize(...SIDEWAYS);
		return game;
	});
	const often = mean(() => {
		const game = open(AvalancheRun, PHONE);
		for (let i = 0; i < 9; i++) game.resize(...(i % 2 ? PHONE : SIDEWAYS));
		return game;
	});
	const pulled = mean(() => {
		const game = open(AvalancheRun, PHONE);
		for (let w = PHONE[0]; w <= SIDEWAYS[0]; w += 18) game.resize(w, 635, 37);
		return game;
	});
	for (const [how, sides] of Object.entries({ turned, often, pulled })) for (const n of sides) assert.ok(n > fresh[0] * 0.7 && n < fresh[0] * 1.35, `${how}: ${n.toFixed(1)} at a side, a fresh one has ${fresh[0].toFixed(1)}`);
	// a run that is paused gets them too
	const paused = mean(() => {
		const game = open(AvalancheRun, PHONE);
		game.start();
		go(game, 3);
		game.state = 'paused';
		game.resize(...SIDEWAYS);
		return game;
	});
	assert.ok(Math.min(...paused) > fresh[0] * 0.6, `paused: ${paused}, a fresh one has ${fresh}`);
});

test('Avalanche Run: nothing new stands in his way when the window changes', () => {
	for (const [from, to] of TURNS) for (let run = 0; run < 30; run++) for (const get of Object.values(RIDES)) {
		const game = open(AvalancheRun, from);
		get(game);
		const old = new Set(game.objs);
		game.resize(...to);
		for (const o of game.objs) if (!old.has(o)) assert.ok(Math.abs(o.x - game.px) > 150, `a ${o.type} ${o.x - game.px} beside him`);
	}
});
