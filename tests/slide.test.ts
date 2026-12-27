import assert from 'node:assert/strict';
import { test } from 'node:test';
import { updateTexts, type FloatText } from '../src/games/draw.js';
import { SlipperySlope } from '../src/games/slide.js';
import { DROPLET_D } from '../src/games/sui-coin.js';
import { Paper, standInBrowser } from './paper.js';
import { yeti } from './yeti.js';

const sfx = new Proxy({}, { get: () => () => undefined });

test('Slippery Slope: the board and its shadow are never cut off, in every theme', () => {
	standInBrowser();
	for (const level of [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 150]) {
		const game = new SlipperySlope({ sfx, onOver() {} } as never);
		game.resize(1130, 635);
		(game as unknown as { level: number }).level = level;
		const screen = new Paper();
		game.draw(screen.getContext() as never, 0);

		const { board } = game as unknown as { board: Paper };
		assert.ok(board.right > 600 && board.bottom > 800, 'the board was drawn');
		assert.ok(board.right <= board.width, `puzzle ${level + 1}: drawn ${board.right} wide in a picture ${board.width} wide`);
		assert.ok(board.bottom <= board.height, `puzzle ${level + 1}: drawn ${board.bottom} high in a picture ${board.height} high`);
		const [, w, h] = screen.pictures.find(([what]) => what === board)!;
		assert.deepEqual([w * 2, h * 2], [board.width, board.height], 'the picture is shown at its own size');
	}
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Open = Record<string, any>;
/** A puzzle with Lofi in this row and column. */
function inRow(row: number, column = 3) {
	const game = new SlipperySlope({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635);
	game.start();
	Object.assign(game, { x: column, y: row, p: { ...game.p, sx: column, sy: row }, texts: [] });
	return game;
}
/** The score, the moves and the hearts end here. */
const SCORE_ENDS = 90;
const SAYS: Record<string, (game: Open) => void> = {
	'a third win at par in a row': (game) => (Object.assign(game, { moves: 0, streak: 2 }), game.win()),
	'a win over par': (game) => ((game.moves = 99), game.win()),
	'an undo': (game) => (Object.assign(game, { history: [{ x: game.x, y: game.y, mask: 0 }], budget: 9 }), game.undo()),
	'a restart': (game) => ((game.budget -= 1), game.restart()),
	'out of moves, with a heart left': (game) => game.outOfMovesWithHeart(),
	'out of moves for good': (game) => game.outOfMoves(),
};

test('Slippery Slope: the words by Lofi never drift over the score, in whatever row he is', () => {
	standInBrowser();
	for (const [name, say] of Object.entries(SAYS))
		for (let row = 0; row < 9; row++) {
			const game = inRow(row);
			say(game);
			let texts: FloatText[] = game.texts;
			assert.ok(texts.length > 0, `${name} says something`);
			for (; texts.length; texts = updateTexts(texts, 1 / 60))
				for (const { txt, y, size } of texts) assert.ok(y - size / 2 > SCORE_ENDS, `${name}, row ${row + 1}: "${txt}" is at ${y.toFixed(0)}`);
		}
});

test('Slippery Slope: the words by Lofi stay on the board, in whatever column he is', () => {
	standInBrowser();
	// the board with its white frame
	const [left, right] = [18, 342];
	for (const [name, say] of Object.entries(SAYS))
		for (let column = 0; column < 7; column++) {
			const game = inRow(4, column);
			say(game);
			// a letter is a little over half as wide as it is tall
			const wide = (game.texts as FloatText[]).map(({ txt, size, x }) => ({ txt, x, half: txt.length * size * 0.28 }));
			for (const { txt, x, half } of wide) assert.ok(x - half >= left && x + half <= right, `${name}, column ${column + 1}: "${txt}" goes from ${(x - half).toFixed(0)} to ${(x + half).toFixed(0)}`);
			assert.equal(new Set(wide.map(({ x }) => x)).size, 1, 'two lines are right under each other');
		}
});

test('Slippery Slope: at a win the row of wins is said by him, and not by the score at the same time', () => {
	standInBrowser();
	const said = (game: Open) => {
		const screen = new Paper();
		game.draw(screen.getContext(), 0);
		return screen.words.filter((words) => words === '3 in a row').length;
	};
	const game = inRow(0, 0);
	SAYS['a third win at par in a row'](game);
	assert.equal(said(game), 1);
	// the next puzzle: by the score again
	while (game.winT > 0) game.update(1 / 60);
	assert.deepEqual([game.texts.length, said(game)], [0, 1]);
});

test('Slippery Slope: a win says its own words only, one under the other', () => {
	standInBrowser();
	for (let row = 0; row < 9; row++) {
		const game = inRow(row);
		SAYS['an undo'](game);
		assert.equal(game.texts.length, 1);
		SAYS['a third win at par in a row'](game);
		const [first, second, ...more]: FloatText[] = game.texts;
		assert.ok(first.txt.startsWith('Par!') && second.txt === '3 in a row' && !more.length, game.texts.map(({ txt }: FloatText) => txt).join(', '));
		assert.ok(second.y - first.y > (first.size + second.size) / 2);
	}
});

/** An open board: the door at the top of a column, a coin half way up, and Lofi at the bottom. */
function straightUp(row = 1, column = 3) {
	const game = new SlipperySlope({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635);
	game.start();
	const grid = Array.from({ length: 9 }, () => Array(7).fill('ice'));
	grid[row][column] = 'exit';
	Object.assign(game, { p: { grid, sx: column, sy: 8, coins: [5 * 7 + column], par: 1 }, x: column, y: 8, mask: 0, texts: [] });
	return game;
}
const shown = (game: Open) => {
	const screen = new Paper();
	game.draw(screen.getContext(), 0);
	return screen;
};
/** The middle of the tile he is on, as it is on the screen. */
const tile = (game: Open) => ({ x: (1130 - 360) / 2 + 26 + (game.x + 0.5) * 44, y: (635 - 540) / 2 - 25 + 104 + (game.y + 0.5) * 44 });
/** Every Sui drop on the screen. */
const drops = (screen: Paper) => screen.stamps.filter(([from]) => from === DROPLET_D).map(([, [a, , , , e, f]]) => ({ x: e + 391.2 * a, y: f + 500 * Math.abs(a) }));
const pass = (game: Open, seconds: number) => {
	for (let i = 0; i < Math.round(seconds * 60); i++) game.update(1 / 60);
};

test('Slippery Slope: the door opens when he has the last coin, and shuts again when he goes back to the start', () => {
	standInBrowser();
	const game = straightUp();
	assert.ok(shown(game).words.includes('1'), 'it wants one coin');
	assert.equal(game.door, 0);
	game.move('up');
	while (!game.mask) game.update(1 / 60);
	pass(game, 0.5);
	assert.equal(game.door, 1, 'wide open');
	assert.ok(!shown(game).words.includes('0'), 'and it says nothing');
	const again = straightUp();
	Object.assign(again, { mask: 1, door: 1 });
	pass(again, 0.1);
	assert.equal(again.door, 1);
	again.budget -= 1;
	again.restart();
	pass(again, 0.5);
	assert.equal(again.door, 0);
});

test('Slippery Slope: at the door he holds up the Sui coin he picked, and the next puzzle waits a little', () => {
	standInBrowser();
	for (const row of [0, 1, 2]) {
		const game = straightUp(row);
		game.move('up');
		while (game.anim) game.update(1 / 60);
		assert.equal(game.level, 0);
		const held = game.winT;
		assert.ok(held >= 1.1 && held <= 1.8, `he has ${held} s`);
		// once he has it up there it stays there until the end
		for (const at of [held * 0.6, held * 0.8, held - 0.1]) {
			const now = straightUp(row);
			now.move('up');
			while (now.anim) now.update(1 / 60);
			pass(now, at);
			const { x, y } = tile(now);
			const coins = drops(shown(now)).filter((drop) => Math.hypot(drop.x - x, drop.y - y) < 60);
			assert.equal(coins.length, 1, `row ${row + 1}, after ${at.toFixed(1)} s`);
			assert.ok(Math.abs(coins[0].x - x) < 20 && coins[0].y < y - 18, 'high in his hand');
		}
		pass(game, held + 0.05);
		assert.equal(game.level, 1);
		assert.equal(drops(shown(game)).length, game.p.coins.length, 'and on he goes: only the coins of the new puzzle');
	}
});

test('Slippery Slope: no words touch him or his coin, whatever he does and wherever he is', () => {
	standInBrowser();
	for (const [name, say] of Object.entries(SAYS))
		for (let row = 0; row < (name.includes('win') ? 3 : 9); row++)
			for (const column of [0, 3, 6]) {
				const game = inRow(row, column);
				say(game);
				const feet = 104 + (row + 0.5) * 44 + 20;
				// with the coin he is taller
				const [top, bottom] = [feet - (name.includes('win') ? 66 : 48), feet];
				for (let texts: FloatText[] = game.texts; texts.length; texts = updateTexts(texts, 1 / 60))
					for (const { txt, y, size, life } of texts) {
						// all but gone by then
						if (life < 0.12) continue;
						assert.ok(y + size / 2 < top || y - size / 2 > bottom, `${name}, row ${row + 1}: "${txt}" is at ${y.toFixed(0)}, he goes from ${top} to ${bottom}`);
					}
			}
});

test('Slippery Slope: at the door in the top row his coin stays clear of the score, the moves and the hearts', () => {
	standInBrowser();
	const game = straightUp(0);
	game.move('up');
	while (game.anim) game.update(1 / 60);
	const above = (635 - 540) / 2 - 25;
	for (; game.winT > 0; game.update(1 / 60)) {
		const { x, y } = tile(game);
		// the ovals of a coin: its line is the widest one that is not see through
		for (const drop of drops(shown(game)).filter((drop) => Math.hypot(drop.x - x, drop.y - y) < 70)) assert.ok(drop.y - 9.5 - above > 86, `its top is at ${(drop.y - 9.5 - above).toFixed(1)}`);
	}
});

type Spot = readonly number[];
const gap = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Him and his coin, frame by frame, from his last slide until the next puzzle comes. */
function film(row: number, dir: 'up' | 'left') {
	const game = straightUp(row);
	if (dir === 'left') Object.assign(game, { x: 6, y: row, p: { ...game.p, sx: 6, sy: row, coins: [row * 7 + 5] } });
	game.move(dir);
	const shots = [];
	while (!game.level) {
		const screen = shown(game);
		const him = yeti(screen)!;
		// the coin in his hands is the last one that is painted
		const [, [a, , , , e, f]] = game.winT ? (screen.stamps.filter(([from]) => from === DROPLET_D).at(-1) ?? [0, [0, 0, 0, 0, NaN, NaN]]) : [0, [0, 0, 0, 0, NaN, NaN]];
		shots.push({ door: game.winT > 0, him, coin: a ? { at: [e + 391.2 * a, f + 500 * a], r: (a * 1000) / 1.056 } : null });
		game.update(1 / 60);
	}
	return shots;
}
const WAYS = [[2, 'up'], [2, 'left'], [0, 'up'], [0, 'left']] as const;

test('Slippery Slope: at the door nothing about him or his coin jumps, from the end of his slide to the next puzzle', () => {
	standInBrowser();
	for (const [row, dir] of WAYS) {
		const shots = film(row, dir);
		const name = (i: number) => `row ${row + 1}, sliding ${dir}, frame ${i}`;
		const first = shots.findIndex(({ door }) => door);
		shots.forEach(({ door, him, coin }, i) => {
			const before = shots[i - 1];
			if (!before) return;
			if (!before.door) {
				// he slides right onto the doorstep: up all the way, or along and never back
				if (dir === 'up') assert.ok(him.feet[0][1] <= before.him.feet[0][1] + 0.01, `${name(i)}: his feet go back down`);
				else assert.ok(him.feet[0][0] <= before.him.feet[0][0] + 0.8, `${name(i)}: his feet go back`);
				return;
			}
			for (const side of [0, 1]) {
				assert.ok(gap(him.feet[side], before.him.feet[side]) < 0.7, `${name(i)}: a foot jumps by ${gap(him.feet[side], before.him.feet[side]).toFixed(1)}`);
				assert.ok(gap(him.fists[side], before.him.fists[side]) < 3.5, `${name(i)}: a fist jumps by ${gap(him.fists[side], before.him.fists[side]).toFixed(1)}`);
			}
			assert.ok(gap(him.head, before.him.head) < 1.6, `${name(i)}: his head jumps by ${gap(him.head, before.him.head).toFixed(1)}`);
			if (coin && !before.coin) assert.ok(coin.r < 2, `${name(i)}: the coin is there at once, ${coin.r.toFixed(1)} big`);
			if (!coin || !before.coin) return;
			assert.ok(gap(coin.at, before.coin.at) < 3.5, `${name(i)}: the coin jumps by ${gap(coin.at, before.coin.at).toFixed(1)}`);
			assert.ok(Math.abs(coin.r - before.coin.r) < 1, `${name(i)}: the coin gets ${(coin.r - before.coin.r).toFixed(1)} bigger at once`);
		});
		assert.ok(first > 0 && shots.at(-1)!.coin, 'he has it at the end');
	}
});

test('Slippery Slope: he lifts the coin slowly at first and softly to a stop, and then he holds it still', () => {
	standInBrowser();
	for (const [row, dir] of WAYS) {
		const way = film(row, dir).flatMap(({ coin }) => (coin ? [coin.at] : []));
		assert.ok(way[0][1] - way.at(-1)![1] > 30, `from ${way[0][1].toFixed(0)} up to ${way.at(-1)![1].toFixed(0)}`);
		// how far it goes from one frame to the next
		const steps = way.slice(1).map((at, i) => gap(at, way[i]));
		const [fast, when] = steps.reduce<[number, number]>((most, step, i) => (step > most[0] ? [step, i] : most), [0, 0]);
		// after a slide to the side he is still coming upright
		assert.ok(steps[0] < fast * (dir === 'up' ? 0.15 : 0.4), `it starts with ${steps[0].toFixed(2)}, and goes ${fast.toFixed(2)} at most`);
		steps.slice(1).forEach((step, i) => assert.ok(Math.abs(step - steps[i]) < fast * 0.12, `row ${row + 1}, frame ${i}: from ${steps[i].toFixed(2)} to ${step.toFixed(2)}`));
		const still = steps.findIndex((step, i) => i > when && step < 0.12);
		assert.ok(still - when > 12, `it takes ${still - when} frames to stop`);
		assert.ok(steps.length - still > 35 && steps.slice(still).every((step) => step < 0.12), `he holds it for ${steps.length - still} frames`);
	}
});

test('Slippery Slope: he holds the coin up beside his head, on the side he looks at, and it never hides his face or his hat', () => {
	standInBrowser();
	for (const [row, dir] of WAYS) {
		const shots = film(row, dir);
		// on its way up it is beside him, and only its last bit is as high as his head
		for (const { him, coin } of shots) if (coin && coin.at[1] < him.head[1] + 14) assert.ok((coin.at[0] - him.head[0]) * him.way - coin.r > 6.5, `it comes ${((coin.at[0] - him.head[0]) * him.way - coin.r).toFixed(1)} near to the middle of his head`);
		const { him, coin } = shots.at(-1)!;
		const [[x, y], r] = [coin!.at, coin!.r];
		assert.ok(r > 8.5 && r < 11, `it is ${r.toFixed(1)} big`);
		assert.ok(y < him.head[1], 'as high as his head and more');
		const [low, high] = him.fists.toSorted(([, a], [, b]) => b - a);
		assert.ok(Math.abs(gap(high, [x, y]) - r) < 3 && high[1] > y + 4, `his hand at ${high.map((v) => v.toFixed(0))} is under the coin at ${[x, y].map((v) => v.toFixed(0))}`);
		assert.ok(low[1] > him.head[1] + 14, 'his other hand is on his hip');
	}
});
