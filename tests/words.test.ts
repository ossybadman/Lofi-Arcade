/** No word that pops up in a game may touch Lofi, whatever he does and whatever he has on. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FloatText } from '../src/games/draw.js';
import { IcebergHop } from '../src/games/hop.js';
import { AvalancheRun } from '../src/games/runner.js';
import { SlipperySlope } from '../src/games/slide.js';
import type { Game } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';
import { apart, HEADS } from './saying.js';
import { undress, wearing } from './wearing.js';

standInBrowser();
undress();
const sfx = new Proxy({}, { get: () => () => undefined });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Open = Game & Record<string, any>;
type Drawn = (game: Open, c: CanvasRenderingContext2D) => void;

/** Goes on for so many pictures and looks at him and at the words in every third one. */
function watch(name: string, game: Open, draw: Drawn, frames: number) {
	for (let i = 0; i < frames; i++) {
		// at the very end a word can hardly be seen any more
		const words = (game.texts as FloatText[]).filter(({ life }) => life > 0.08);
		if (words.length && i % 3 === 0) {
			const him = new Paper();
			draw(game, him.getContext() as CanvasRenderingContext2D);
			for (const word of words) assert.ok(apart(word, him) > 2, `${name}, ${i} pictures later: "${word.txt}" is ${apart(word, him).toFixed(1)} away from him`);
		}
		game.update(1 / 60);
	}
}

/** Avalanche Run: him alone, without the stars and the wind around him. */
const skier: Drawn = (game, c) => {
	game.drawRush = () => {};
	const stars = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(game), 'hurt')!;
	Object.defineProperty(game, 'hurt', { configurable: true, get: () => null });
	game.drawLofi(c, 0);
	Object.defineProperty(game, 'hurt', stars);
};
function ride() {
	const game = new AvalancheRun({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635, 37);
	game.start();
	Object.assign(game, { objs: [], strew() {} });
	for (let i = 0; i < 60; i++) game.update(1 / 60);
	return game;
}
/** He comes upon this, a little to the side of him. */
function meets(game: Open, type: string, side = 0) {
	game.objs = [{ type, x: game.px + side, y: game.py + (type === 'shield' ? -16 : 4), s: 1.05, vx: 0, rot: 0.6 }];
	game.update(1 / 60);
	assert.equal(game.texts.length, 1, `he meets the ${type} and there is a word`);
	return game;
}
const RUN: Record<string, () => Open> = {
	'a pine at his left': () => meets(ride(), 'tree', -5),
	'a pine at his right': () => meets(ride(), 'tree', 5),
	'a stone at his left': () => meets(ride(), 'rock', -5),
	'speed ice': () => meets(ride(), 'ice'),
	'a jump pad': () => meets(ride(), 'ramp'),
	'a shield': () => meets(ride(), 'shield'),
	'a hit on his shield': () => meets(Object.assign(ride(), { shield: true }), 'tree', 3),
	'a landing': () => {
		const game = Object.assign(ride(), { air: 0.01, airMax: 0.8 });
		game.update(1 / 60);
		assert.equal(game.texts.length, 1);
		return game;
	},
	'a shield up in the air': () => meets(Object.assign(ride(), { air: 0.6, airMax: 0.8 }), 'shield'),
	'speed ice under the longest jump': () => meets(Object.assign(ride(), { air: 1.3, airMax: 1.4 }), 'ice'),
};

test('Avalanche Run: no word touches him, whatever he runs into and whatever he has on', () => {
	for (const head of HEADS) wearing(head, () => Object.entries(RUN).forEach(([name, make]) => watch(`${name}, with ${head.join(' and ') || 'nothing'} on`, make(), skier, 50)));
});

test('Avalanche Run: when he jumps, the words above him are gone', () => {
	const game = meets(ride(), 'ice');
	for (let i = 0; i < 6; i++) game.update(1 / 60);
	game.objs = [{ type: 'ramp', x: game.px, y: game.py + 4, s: 1, vx: 0, rot: 0 }];
	game.update(1 / 60);
	assert.ok(game.air > 0, 'he is in the air');
	assert.deepEqual(game.texts.map(({ txt }: FloatText) => txt), ['Jump!']);
	watch('a jump right after speed ice', game, skier, 50);
});

test('Avalanche Run: two words at once are one above the other', () => {
	const game = ride();
	game.air = 0.01;
	game.airMax = 0.8;
	game.objs = [{ type: 'ice', x: game.px, y: game.py + 4, s: 1, vx: 0, rot: 0 }];
	game.update(1 / 60);
	const [first, second]: FloatText[] = game.texts;
	assert.deepEqual([first.txt, second.txt], ['+50 Big air!', 'Boost!']);
	assert.ok(second.y - first.y >= (first.size + second.size) / 2 + 4, `${first.y} and ${second.y}`);
});

/** Iceberg Hop: he lands in the middle of the ice after the next one, and it cracks. */
function lands() {
	const game = new IcebergHop({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635, 37);
	game.start();
	game.update(1 / 60);
	const ice = game.floes.find((f: { id: number }) => f.id === game.cur + 2);
	Object.assign(ice, { cracked: true, crackT: -1, drift: 0, x: ice.baseX, bottle: null });
	game.lx = ice.x;
	game.land();
	assert.equal(game.texts.length, 3);
	return game;
}
const hopper: Drawn = (game, c) => game.drawLofiPose(c, game.lx, game.t, false);

test('Iceberg Hop: no word touches him after a landing, whatever he has on', () => {
	for (const head of HEADS) wearing(head, () => watch(`with ${head.join(' and ') || 'nothing'} on`, lands(), hopper, 40));
});

test('Iceberg Hop: when he jumps again right away, the words above him are gone', () => {
	for (const wait of [3, 20]) {
		const game = lands();
		game.press();
		for (let i = 0; i < wait; i++) game.update(1 / 60);
		game.release();
		assert.ok(game.jump, 'he is in the air');
		watch(`a jump after ${wait} pictures`, game, hopper, 34);
	}
});

/** Slippery Slope: he stands in this row, in the middle of the board. */
function onIce(row: number) {
	const game = new SlipperySlope({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635);
	game.start();
	// nothing is in his way, here and on the board after this one
	const grid = game.p.grid.map((tiles: string[]) => tiles.map(() => 'ice'));
	Object.assign(game, { x: 3, y: row, p: { ...game.p, grid, sx: 3, sy: row }, texts: [], next: () => Object.assign(game, { x: 3, y: 7, cheer: 0 }) });
	return game;
}
/** The board starts at 26, 104, and a tile is 44 wide. */
const slider: Drawn = (game, c) => {
	const { from, to, u } = game.anim ?? { from: { px: 26 + (game.x + 0.5) * 44, py: 104 + (game.y + 0.5) * 44 }, to: { px: 0, py: 0 }, u: 0 };
	game.drawHim(c, from.px + (to.px - from.px) * u, from.py + (to.py - from.py) * u, 0);
};
const SAYS: Record<string, (game: Open) => void> = {
	'a win at par': (game) => (Object.assign(game, { moves: 0, streak: 2 }), game.win()),
	'a win over par': (game) => ((game.moves = 99), game.win()),
	'after an undo': (game) => (Object.assign(game, { history: [{ x: game.x, y: game.y, mask: 0 }], budget: 9 }), game.undo()),
	'out of moves': (game) => game.outOfMoves(),
};

test('Slippery Slope: no word touches him, whatever row he is in and whatever he has on', () => {
	for (const head of HEADS)
		wearing(head, () => {
			for (const [name, say] of Object.entries(SAYS))
				for (const row of [0, 1, 2, 5]) {
					const game = onIce(row);
					say(game);
					watch(`${name}, row ${row + 1}, with ${head.join(' and ') || 'nothing'} on`, game, slider, 60);
				}
		});
});

test('Slippery Slope: when he slides on right away, no word is in his way', () => {
	for (const head of [[], ['crown', 'cape', 'scarf', 'goggles', 'boots']] as typeof HEADS)
		wearing(head, () => {
			for (const [name, say] of Object.entries(SAYS).filter(([what]) => what !== 'out of moves'))
				for (const row of [0, 1, 4])
					for (const ways of [['up'], ['down'], ['left', 'up'], ['right', 'down']])
						for (const wait of [0, 12]) {
							const game = onIce(row);
							say(game);
							for (let i = 0; i < wait; i++) game.update(1 / 60);
							for (const way of ways) {
								while (game.anim) game.update(1 / 60);
								game.move(way);
							}
							watch(`${name}, row ${row + 1}, then ${ways.join(' and ')} after ${wait} pictures`, game, slider, 50);
						}
		});
});
