import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maxPlausibleScore } from '../shared/games.js';
import { updateTexts, type FloatText } from '../src/games/draw.js';
import { LINES } from '../src/games/lofi-lines.js';
import { PAINT } from '../src/games/lofi.js';
import { drawCoin, drawDoor } from '../src/games/slide-blocks.js';
import { SCENES } from '../src/games/slide-scenes.js';
import { bestMove, SlipperySlope, slide } from '../src/games/slide.js';
import { DROPLET_D } from '../src/games/sui-coin.js';
import { Paper, standInBrowser } from './paper.js';
import { corners } from './spots.js';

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

test('Slippery Slope: the land is painted to the edge of its picture and shown at its own size, so no dark line is left at the edge of the window', () => {
	standInBrowser();
	const game = new SlipperySlope({ sfx, onOver() {} } as never) as unknown as Open;
	// at 2 screen points each this window ends between two of them, as most do on a screen set to 125 or 150 percent
	game.resize(1129.7, 634.8);
	const screen = new Paper();
	const sizes: number[][] = [];
	const scene = { ...game.scene, bg: (_: unknown, w: number, h: number) => sizes.push([w * 2, h * 2]), live: (_: unknown, w: number, h: number) => sizes.push([w * 2, h * 2]) };
	const draw = (one: object, t: number) => (Object.defineProperty(game, 'scene', { value: one, configurable: true }), game.draw(screen.getContext(), t));
	draw(scene, 0);
	const first = game.bg;
	assert.deepEqual([first.width, first.height], [2260, 1270], 'the picture covers the whole window');
	// and so does the one that fades out when the next scene comes
	game.level = 10;
	draw({ ...scene }, 1);
	const shown = screen.pictures.filter(([what]) => what === first || what === game.bg);
	assert.deepEqual(shown.map(([what]) => (what === first ? 'first' : 'next')), ['first', 'next', 'first']);
	for (const [what, w, h] of shown) assert.deepEqual([w * 2, h * 2], [(what as Paper).width, (what as Paper).height], 'shown at its own size');
	for (const size of sizes) assert.deepEqual(size, [2260, 1270], 'painted to its edge, and what moves on it fits it');
});

/** A puzzle with Lofi in this row and column. The one after it starts in the same column, at the bottom. */
function inRow(row: number, column = 3) {
	const game = new SlipperySlope({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635);
	game.start();
	Object.assign(game, { x: column, y: row, p: { ...game.p, sx: column, sy: row }, texts: [], next: () => Object.assign(game, { x: column, y: 8 }) });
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
			assert.equal(game.texts.length, 1, 'one thing at a time');
			// a letter is a little over half as wide as it is tall
			const [{ txt, size, x }]: FloatText[] = game.texts;
			const half = txt.length * size * 0.28;
			assert.ok(x - half >= left && x + half <= right, `${name}, column ${column + 1}: "${txt}" goes from ${(x - half).toFixed(0)} to ${(x + half).toFixed(0)}`);
		}
});

test('Slippery Slope: a win says its points by him, and the row of wins stands under the score', () => {
	standInBrowser();
	const game = inRow(0, 0);
	SAYS['an undo'](game);
	SAYS['a third win at par in a row'](game);
	assert.deepEqual(game.texts.map(({ txt }: FloatText) => txt.replace(/\d+$/, 'n')), ['Perfect! +n'], 'and nothing said before gets in the way');
	assert.equal(shown(game).words.filter((words) => words === 'streak ×3').length, 1);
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
const shown = (game: Open, t = 0) => {
	const screen = new Paper();
	game.draw(screen.getContext(), t);
	return screen;
};
/** The middle of the tile he is on, as it is on the screen. */
const tile = (game: Open) => ({ x: (1130 - 360) / 2 + 26 + (game.x + 0.5) * 44, y: (635 - 540) / 2 - 25 + 104 + (game.y + 0.5) * 44 });
/** Every Sui drop on the screen. */
const drops = (screen: Paper) => screen.stamps.filter(([from]) => from === DROPLET_D).map(([, [a, , , , e, f]]) => ({ x: e + 391.2 * a, y: f + 500 * Math.abs(a) }));
const pass = (game: Open, seconds: number) => {
	for (let i = 0; i < Math.round(seconds * 60); i++) game.update(1 / 60);
};

/** How big the round parts of the coin over his head are for its size, from its edge to its middle. */
const TRACED = (() => {
	const far = (line: string) => {
		const [xs, ys] = [0, 1].map((i) => corners(line).flat().map((p) => p[i]));
		return (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)) / 4;
	};
	const { ink, rim, coin, drop } = LINES.coin;
	const ys = corners(drop).flat().map(([, y]) => y);
	return { rim: far(rim) / far(ink), face: far(coin) / far(ink), drop: (Math.max(...ys) - Math.min(...ys)) / far(ink) };
})();

test('Slippery Slope: the coins on the board are the one he holds over his head, painted whole', () => {
	standInBrowser();
	const paper = new Paper();
	drawCoin(paper.getContext() as CanvasRenderingContext2D, 100, 100);
	assert.deepEqual([...new Set(paper.colors)], [PAINT.ink, PAINT.rim, PAINT.dim, PAINT.coin, PAINT.drop], 'its colors and no others');
	assert.deepEqual([paper.stops.length, paper.boxes.length, paper.words.length], [0, 0, 0], 'no glow and no glint');
	// all of it is inside of its edge
	const [edge, rim, , face] = paper.dots;
	for (const [x, y, r] of paper.dots) assert.ok(Math.hypot(x - 100, y - 100) + r <= edge[2] + 2);
	assert.ok(edge[2] >= 11 && edge[2] <= 14, `it is ${edge[2]} big`);
	// small as it is, its lines are a little wider than in the picture
	assert.ok(Math.abs(rim[2] / edge[2] - TRACED.rim) < 0.08 && Math.abs(face[2] / edge[2] - TRACED.face) < 0.1, `${rim[2] / edge[2]}, ${face[2] / edge[2]}`);
	const [[, by]] = paper.stamps.filter(([from]) => from === DROPLET_D);
	assert.ok(Math.abs((by[3] * 1000) / edge[2] - TRACED.drop) < 0.06, `its drop is ${(by[3] * 1000) / edge[2]} tall, in the picture ${TRACED.drop}`);
	// that is how they lie on the board
	const game = straightUp();
	const [{ x, y }] = drops(shown(game));
	const { x: left } = tile(game);
	assert.ok(Math.abs(x - left) < 1 && Math.abs(y - (tile(game).y - 3 * 44)) < 2);
});

test('Slippery Slope: the number on the door stands on the same coin', () => {
	standInBrowser();
	for (const { door } of SCENES) {
		const paper = new Paper();
		drawDoor(paper.getContext() as CanvasRenderingContext2D, 0, 0, { open: 0, left: 2, t: 0, look: door });
		const [rim, face] = [PAINT.rim, PAINT.coin].map((color) => paper.colors.indexOf(color));
		assert.ok(rim >= 0 && face > rim);
		assert.ok(paper.words.includes('2'));
	}
});

test('Slippery Slope: the door opens when he has the last coin, and shuts again when he goes back to the start', () => {
	standInBrowser();
	const game = straightUp();
	// he stops under a rock, right after the coin
	game.p.grid[3][3] = 'rock';
	game.score = 7;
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

const WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;
/** The first way he can slide from where he is. */
const free = (game: Open) => (Object.keys(WAYS) as (keyof typeof WAYS)[]).find((dir) => slide(game.p, game.x, game.y, game.mask, WAYS[dir][0], WAYS[dir][1]).path.length)!;

test('Slippery Slope: at the door the next puzzle is there at once, and he can slide on right away', () => {
	standInBrowser();
	for (const row of [0, 1, 2]) {
		const game = straightUp(row);
		const last = game.p;
		game.move('up');
		while (game.anim) game.update(1 / 60);
		assert.notEqual(game.p, last);
		assert.deepEqual([game.level, game.x, game.y, game.mask, game.door], [1, game.p.sx, game.p.sy, 0, 0]);
		assert.ok(game.score > 0 && game.solved === 1);
		assert.equal(drops(shown(game)).length, game.p.coins.length, 'only the coins of the new puzzle lie there');
		game.move(free(game));
		assert.ok(game.anim, 'he is off');
		assert.equal(game.moves, 1);
	}
});

test('Slippery Slope: a key that is held down slides him once, and never takes a move from the next puzzle', () => {
	standInBrowser();
	const game = straightUp();
	assert.ok(game.keyDown('ArrowUp'));
	for (let i = 0; i < 90; i++) {
		game.update(1 / 60);
		assert.ok(game.keyDown('ArrowUp', true), 'the page never scrolls with it');
	}
	assert.deepEqual([game.level, game.moves, game.anim], [1, 0, null]);
	// another key counts, and so does the same one when it is pressed again
	game.p.grid = game.p.grid.map((row: string[]) => row.map(() => 'ice'));
	game.keyDown('ArrowDown', true);
	pass(game, 1);
	game.keyDown('ArrowUp');
	assert.deepEqual([game.moves, game.anim.dir], [game.p.sy === 8 ? 1 : 2, 'up']);
});

test('Slippery Slope: a swipe that began on the last puzzle does nothing on the next one', () => {
	standInBrowser();
	const game = straightUp();
	game.move('up');
	const swipe = () => {
		const { x, y } = tile(game);
		const [dx, dy] = WAYS[free(game)];
		return [x + dx * 60, y + dy * 60];
	};
	game.pointerDown(500, 400);
	while (!game.level) game.update(1 / 60);
	game.pointerUp(...swipe());
	assert.deepEqual([game.moves, game.anim], [0, null]);
	const { x, y } = tile(game);
	game.pointerDown(x, y);
	game.pointerUp(...swipe());
	assert.equal(game.moves, 1, 'the one after it counts');
});

test('Slippery Slope: the last board melts away over the next one in a moment', () => {
	standInBrowser();
	const game = straightUp();
	shown(game, 7);
	const last = game.board;
	game.move('up');
	while (!game.level) game.update(1 / 60);
	const seen = (t: number) => shown(game, t).pictures.filter(([what]) => what === last || what === game.board).map(([what, , , alpha]) => [what === last ? 'last' : 'next', alpha]);
	assert.deepEqual(seen(8), [['next', 1], ['last', 1]]);
	const [, [, half]] = seen(8.1);
	assert.ok(Number(half) > 0.3 && Number(half) < 0.7, `half way it is at ${half}`);
	assert.deepEqual(seen(8.25), [['next', 1]], 'and then it is gone');
});

test('Slippery Slope: a perfect player who never stops to think gets no more than the server believes', () => {
	standInBrowser();
	const game = new SlipperySlope({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635);
	game.start();
	let most = 0;
	for (let i = 1; game.level < 70; i++) {
		if (!game.anim) game.move(bestMove(game.p, game.x, game.y, game.mask)!.dir);
		game.update(1 / 60);
		most = Math.max(most, game.score / maxPlausibleScore('slide', (i / 60) * 1000));
	}
	assert.ok(most < 0.9, `he gets ${(most * 100).toFixed(0)} percent of it`);
});

test('Slippery Slope: no words touch him, whatever he does and wherever he is', () => {
	standInBrowser();
	for (const [name, say] of Object.entries(SAYS))
		for (let row = 0; row < 9; row++)
			for (const column of [0, 3, 6]) {
				const game = inRow(row, column);
				say(game);
				const feet = 104 + (game.y + 0.5) * 44 + 20;
				// with the coin over his head he is taller
				const top = feet - (name.includes('win') ? 66 : 48);
				for (let texts: FloatText[] = game.texts; texts.length; texts = updateTexts(texts, 1 / 60))
					for (const { txt, y, size, life } of texts) {
						// all but gone by then
						if (life < 0.12) continue;
						assert.ok(y + size / 2 < top || y - size / 2 > feet, `${name}, row ${row + 1}: "${txt}" is at ${y.toFixed(0)}, he goes from ${top} to ${feet}`);
					}
			}
});
