/** He skis across the slope: it goes on to both sides, with as much in his way there as straight down. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AvalancheRun } from '../src/games/runner.js';
import type { Game } from '../src/games/types.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Open = Game & Record<string, any>;
type Thing = { type: string; x: number; y: number; hit?: boolean; gone?: boolean };
const sfx = new Proxy({}, { get: () => () => undefined });
const PHONE = [423, 918, 46] as const;
const COMPUTER = [1016, 635, 37] as const;
const LETHAL = ['tree', 'rock', 'roller'];

function open(view: readonly [number, number, number]) {
	const game = new AvalancheRun({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(view[0], view[1], view[2]);
	game.start();
	return game;
}
/** Skis for so many seconds with the finger held at one side of the screen (-1 or 1) or not at all (0), and tells after every step. The avalanche never gets him. */
function ski(game: Open, seconds: number, way: number, each: (game: Open) => void) {
	for (let i = 0; i < seconds * 60; i++) {
		if (way) game.pointerDown(game.vw / 2 + way * (game.vw / 2 - 12), 0);
		else game.pointerUp();
		game.gap = 170;
		game.update(1 / 60);
		each(game);
	}
}
const crashes = (view: readonly [number, number, number], way: number, runs = 10, seconds = 45) => {
	let all = 0;
	for (let run = 0; run < runs; run++) {
		const game = open(view);
		let before = 0;
		ski(game, seconds, way, () => {
			if (game.stumble > before + 0.3) all++;
			before = game.stumble;
		});
	}
	return (all / runs / seconds) * 60;
};

test('whoever holds one side of the screen runs into as much as whoever never steers, on a phone and on a computer', () => {
	for (const view of [PHONE, COMPUTER]) {
		const straight = crashes(view, 0);
		for (const way of [-1, 1]) {
			const sideways = crashes(view, way);
			assert.ok(sideways > straight * 0.6 && sideways < straight * 2.2, `${view[0]} wide, ${way < 0 ? 'left' : 'right'}: ${sideways.toFixed(1)} crashes a minute, straight down ${straight.toFixed(1)}`);
		}
	}
});

test('the slope has as many trees and rocks on the side he skis to as on the one he leaves, and as many as straight down', () => {
	/** Trees and rocks on the screen for every 100,000 square pixels, left and right of its middle. */
	const thick = (way: number) => {
		const sum = [0, 0];
		let times = 0;
		for (let run = 0; run < 14; run++) {
			const game = open(PHONE);
			ski(game, 24, way, ({ t, objs, camX, vw, vh }) => {
				if (t < 6 || Math.round(t * 60) % 30) return;
				times++;
				for (const { type, x, y } of objs as Thing[]) if (type !== 'roller' && LETHAL.includes(type) && Math.abs(x - camX) < vw / 2 && y > 0 && y < vh) sum[x < camX ? 0 : 1]++;
			});
		}
		return sum.map((n) => (n / times / ((PHONE[0] / 2) * PHONE[1])) * 1e5);
	};
	const straight = thick(0).reduce((a, b) => a + b) / 2;
	for (const way of [-1, 1]) for (const [i, n] of thick(way).entries()) assert.ok(n > straight * 0.7 && n < straight * 1.4, `skiing ${way < 0 ? 'left' : 'right'}, ${i ? 'right' : 'left'} half: ${n.toFixed(2)}, straight down ${straight.toFixed(2)}`);
});

test('nothing appears out of nowhere: whatever is new is still outside the screen', () => {
	for (const view of [PHONE, COMPUTER]) for (const way of [-1, 0, 1]) {
		const game = open(view);
		let old = new Set(game.objs);
		ski(game, 20, way, ({ objs, camX, vw, vh }) => {
			for (const o of objs as Thing[]) if (!old.has(o)) assert.ok(Math.abs(o.x - camX) > vw / 2 + 25 || o.y > vh + 30, `a ${o.type} at ${(o.x - camX + vw / 2).toFixed()}, ${o.y.toFixed()} on a screen of ${vw} by ${vh}`);
			old = new Set(objs);
		});
	}
});

test('swinging from side to side never piles up more, and nothing stands in something else', () => {
	const game = open(PHONE);
	let most = 0;
	for (let turn = 0; turn < 40; turn++)
		ski(game, 0.7, turn % 2 ? 1 : -1, ({ objs, camX, vw, vh }) => {
			most = Math.max(most, (objs as Thing[]).filter(({ x, y }) => Math.abs(x - camX) < vw / 2 && y > 0 && y < vh).length);
		});
	assert.ok(most < 22, `${most} things on the screen at once`);
	const still = (game.objs as Thing[]).filter(({ type }) => type === 'tree' || type === 'rock');
	for (const a of still) for (const b of still) if (a !== b) assert.ok(Math.abs(a.x - b.x) > 20 || Math.abs(a.y - b.y) > 14, `${a.type} and ${b.type}`);
});

/** Nothing in his way. */
const bare = (game: Open) => Object.assign(game, { objs: [] });

test('at full tilt he sees early enough what is on that side, on every phone', () => {
	for (const view of [PHONE, [424, 640, 40], [423, 760, 46], COMPUTER] as const) for (const way of [-1, 1]) {
		const game = open(view);
		// how many seconds away the edge of the screen is on that side
		const sight = Array.from({ length: 180 }, () => {
			bare(game).pointerDown(game.vw / 2 + way * (game.vw / 2 - 12), 0);
			game.update(1 / 60);
			return (game.vw / 2 - way * (game.px - game.camX)) / (way * game.vx);
		});
		const [least, last] = [Math.min(...sight), sight[sight.length - 1]];
		assert.ok(least > 0.39 && last > 0.6, `${view[0]} wide: ${least.toFixed(2)} s at the least, ${last.toFixed(2)} s in the end`);
	}
});

test('on a wide screen the view is the one it always was, and steering is the same on every screen', () => {
	const rides = [PHONE, COMPUTER].map((view) => {
		const game = open(view);
		const seen: { off: number; vx: number; middle: number }[] = [];
		for (let i = 0; i < 60 * 6; i++) {
			// a finger that goes out to the right, comes back, and goes out to the left
			game.pointerDown(game.vw / 2 + 190 * Math.sin(i / 40), 0);
			bare(game).update(1 / 60);
			seen.push({ off: game.px, vx: game.vx, middle: game.px - game.camX });
		}
		return seen;
	});
	rides[0].forEach(({ off, vx }, i) => assert.ok(Math.abs(off - rides[1][i].off) < 1e-6 && Math.abs(vx - rides[1][i].vx) < 1e-6, `after ${i} steps`));
	// a little behind him, never more than before
	let follow = 0;
	rides[1].forEach(({ off, middle }) => {
		follow += (off - follow) * (5 / 60);
		assert.ok(Math.abs(off - follow - middle) < 1e-6);
	});
	// on a phone he never comes near the edge, and small turns leave the view as it was
	assert.ok(rides[0].every(({ middle }) => Math.abs(middle) < 100), `${Math.max(...rides[0].map(({ middle }) => Math.abs(middle)))} from the middle`);
	const [phone, wide] = [open(PHONE), open(COMPUTER)].map((game) => {
		for (let i = 0; i < 120; i++) bare(game).pointerDown(game.vw / 2 + 60, 0), game.update(1 / 60);
		return game.px - game.camX;
	});
	assert.equal(phone, wide);
});
