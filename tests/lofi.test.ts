import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CANOPY } from '../src/games/canopy.js';
import { BlizzardGlide } from '../src/games/glide.js';
import { IcebergHop } from '../src/games/hop.js';
import { LINES } from '../src/games/lofi-lines.js';
import { PARTS } from '../src/games/lofi-parts.js';
import { drawLofi, spot, type Look } from '../src/games/lofi.js';
import { keepOnly, wear } from '../src/games/outfit.js';
import { AvalancheRun } from '../src/games/runner.js';
import { SlipperySlope } from '../src/games/slide.js';
import { SnowballStack } from '../src/games/stack.js';
import { DROPLET_D } from '../src/games/sui-coin.js';
import { GAME_IDS, type Game, type GameId } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';
import { apart } from './saying.js';
import { corners, seen, type Lines } from './spots.js';
import { yeti } from './yeti.js';

standInBrowser();

/** One name for the colors that look the same. */
const PLAIN: Record<string, string> = { shade: 'gray', chin: 'gray' };

/** Spots read straight from the official pictures, pixel by pixel. Nothing means the background shows there. */
const PICTURES: Record<string, [layers: Lines[], spots: Record<string, [x: number, y: number][]>]> = {
	'standing, arms down': [
		[LINES.stand],
		{
			nothing: [[-27.2, -5.4], [16.5, -51.5], [19.9, -88.5], [13, -111.4], [26.1, -33.7], [22.6, -40.3], [27, -69.5], [-18.5, -108.5], [-26.6, -87.5], [-22.8, -117.7], [15.5, -58.1]],
			fur: [[-10.6, -92.3], [-8.3, -25.9], [12.3, -40.3], [-5.5, -31.4], [9.9, -47.4], [-2.5, -81.9], [5.2, -55.7], [-6.1, -75.9], [2.5, -97.7]],
			skin: [[-20.1, -55.2], [14.6, -8.1], [-18.5, -4.8], [-13.7, -5], [12.8, -8.1], [25.9, -56.6], [14.8, -7], [-18.3, -57.2]],
			gray: [[-18.5, -81.5], [-6.3, -66.1], [-8.1, -53], [-22.8, -68.3], [5.4, -34.8], [17, -66.6], [-13, -29], [15.2, -77], [5.9, -100.5], [-2.1, -105.2], [2.3, -100.6]],
			ink: [[-15.2, -44.3], [15, -43.9], [-3.7, -114.6], [6.6, -108.5], [-10.5, -106.3], [20.1, -56.6], [-22.6, -84.3], [-12.8, -55.4], [-24.3, -79.9], [-25.5, -66.6]],
		},
	],
	'arms up with a Sui coin': [
		[LINES.coin, LINES.up],
		{
			nothing: [[-16.2, -67.5], [-14.1, -141], [-29.2, -25.3], [24.3, -70.5], [-28.4, -9.9], [-16.2, -14.6], [4.4, -119.6], [-28.3, -140.8], [-25.1, -51.9]],
			fur: [[10.5, -33.8], [7.5, -40.7], [22.3, -103.7], [-5, -71.1], [8.1, -84.3], [2, -58.3], [-18.3, -106.9], [-5.3, -45]],
			skin: [[-10.7, -128.4], [-8, -4.1], [-15.6, -125.6], [14.4, -127.5], [-13.7, -0.8], [5.1, -4.9], [14.1, -1]],
			gray: [[-13.2, -51.7], [-13.2, -77.5], [-23.5, -98.3], [28.6, -107.2], [10.4, -67.7], [7.5, -12], [-9.8, -15.4], [3.4, -101.9], [0.2, -101.3]],
			coin: [[-1.4, -130.5], [-7.4, -133.8], [-10.1, -135.3], [1.9, -134], [0.5, -125.9], [4.4, -129.5]],
			ink: [[-23.7, -95], [18.4, -2.5], [22.9, -1.3], [-0.2, -111.1], [5.1, -109.8], [7.1, -111], [21.7, 0.2], [-4.1, -19.3]],
		},
	],
	'the big blue canopy': [
		[CANOPY],
		{
			nothing: [[-51.2, -22.4], [-19.4, -40.9], [46.7, -28.2], [40.8, -42.1], [50.9, -6.2], [-46.3, -40.6], [5, -0.4], [-41.2, 2.1], [-19.3, -0.7]],
			blue: [[36.6, -24.2], [1.6, -21.5], [45.6, -9.3], [-7.2, -31.3], [18.1, -19.6], [-33.4, -16.6], [26.1, -35], [-26.3, -30.8]],
			deep: [[9.3, -17.5], [-34.2, -6.2], [-15.4, -17.6], [-6, -8.8], [31.3, -7.5], [44.3, -7.1], [18.3, -4.9], [-47, -3.7]],
		},
	],
};
for (const [name, [layers, spots]] of Object.entries(PICTURES))
	test(`Lofi, ${name}: every spot has the color it has in the official picture`, () => {
		const all = layers.flatMap((lines) => Object.entries(lines) as [string, string][]);
		const color = (x: number, y: number) => PLAIN[seen(all, x, y)] ?? seen(all, x, y);
		for (const [want, list] of Object.entries(spots)) for (const [x, y] of list) assert.equal(color(x, y), want, `at ${x}, ${y}`);
	});

test('Lofi: his feet stand at (0, 0) and he is 117 units tall', () => {
	const ys = corners(LINES.stand.ink).flat().map(([, y]) => y);
	assert.ok(Math.abs(Math.max(...ys)) < 3, `his soles are at ${Math.max(...ys)}`);
	assert.ok(Math.abs(Math.min(...ys) + 117) < 2, `the top of his head is at ${Math.min(...ys)}`);
});

const draw = (look: Look, s = 1) => {
	const paper = new Paper();
	drawLofi(paper.getContext() as CanvasRenderingContext2D, 100, 100, s, look);
	return paper;
};

test('Lofi: however he moves, his drawing stays whole and the same', () => {
	keepOnly(() => false);
	for (const pose of ['stand', 'up', 'coin'] as const) {
		const still = draw({ pose }).lines.map(([d]) => d);
		const all = [...(pose === 'coin' ? Object.values(LINES.coin) : []), ...Object.values(LINES[pose === 'coin' ? 'up' : pose])];
		assert.deepEqual(still, all, 'all of the drawing and nothing else');
		for (const look of [{ lean: 0.4 }, { squash: 1 }, { squash: -0.5 }, { side: -1 }, { up: 30, t: 3 }]) assert.deepEqual(draw({ pose, ...look }).lines.map(([d]) => d), still, JSON.stringify(look));
	}
});

test('Lofi: he looks right or left, and the drop on his coin is never in a mirror', () => {
	keepOnly(() => false);
	for (const side of [1, -1]) for (const [d, scale] of draw({ pose: 'coin', side }).lines) assert.equal(Math.sign(scale), d === LINES.coin.drop ? 1 : side);
});

test('Lofi: the drop on his cap is never in a mirror either, not even where he looks left', () => {
	wear('cap');
	for (const look of [{ side: 1 }, { side: -1 }]) {
		const drops = draw(look).lines.filter(([d]) => d === DROPLET_D);
		assert.deepEqual(drops.map(([, scale]) => Math.sign(scale)), [1], JSON.stringify(look));
	}
	keepOnly(() => false);
});

test('Lofi: when he fades, his ink never shows through his fur', () => {
	keepOnly(() => false);
	const paper = draw({ alpha: 0.4 });
	assert.deepEqual(paper.lines, [], 'none of his layers is see through by itself');
	assert.equal(paper.pictures.length, 1);
	const [sheet, , , alpha] = paper.pictures[0];
	assert.equal(alpha, 0.4);
	assert.deepEqual((sheet as Paper).lines.map(([d]) => d), Object.values(LINES.stand), 'he is put together first');
});

test('Lofi: in a hop he leaves the ground and his shadow stays on it', () => {
	keepOnly(() => false);
	const [ground, air] = [draw({}), draw({ up: 30 })];
	assert.equal(ground.lines[0][2] - air.lines[0][2], 30);
	assert.equal(air.ovals[0][1], ground.ovals[0][1]);
	assert.ok(air.ovals[0][2] < ground.ovals[0][2], 'and gets smaller');
	assert.equal(draw({ shadow: false }).ovals.length, 0);
});

test('Lofi: small as he is on a board, he keeps an outline that can be seen', () => {
	keepOnly(() => false);
	// the outline of the official drawing is 0.9 units wide
	const outline = (s: number) => 0.9 * s + draw({}, s).strokes.reduce((most, [d, width]) => Math.max(most, d === LINES.stand.ink ? width / 2 : 0), 0);
	for (const s of [0.3, 0.42, 0.5, 0.72, 0.8, 0.95]) assert.ok(outline(s) > 0.99 && outline(s) < 1.01, `${s}: ${outline(s)}`);
	assert.deepEqual(draw({}, 1.2).strokes, [], 'big, he is the official drawing and nothing else');
});

test('Lofi: a point of his drawing can be found on the ground he stands on', () => {
	const near = (got: { x: number; y: number }, x: number, y: number) => assert.ok(Math.hypot(got.x - x, got.y - y) < 0.01, `${got.x}, ${got.y}`);
	near(spot(0.5, {}, 40, -80), 20, -40);
	near(spot(0.5, { side: -1 }, 40, -80), -20, -40);
	near(spot(1, { lean: Math.PI / 2 }, 0, -100), 100, 0);
	near(spot(1, { squash: 1 }, 10, -100), 11.2, -85);
});

test('Lofi: he is drawn in code, so no game waits for a picture', () => {
	let asked = 0;
	standInBrowser();
	const old = globalThis.Image;
	Object.assign(globalThis, { Image: class { constructor() { asked++; } } });
	const paper = draw({ t: 1 });
	for (const id of GAME_IDS) shows(play(id));
	Object.assign(globalThis, { Image: old });
	assert.equal(asked, 0);
	assert.equal(paper.pictures.length, 0);
	assert.doesNotMatch(readFileSync(new URL('../src/games/draw.ts', import.meta.url), 'utf8'), /new Image/);
});

// ---------- in the games ----------
const GAMES = { runner: AvalancheRun, stack: SnowballStack, hop: IcebergHop, slide: SlipperySlope, glide: BlizzardGlide };
const sfx = new Proxy({}, { get: () => () => undefined });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Open = Game & Record<string, any>;

function play(id: GameId) {
	keepOnly(() => false);
	const game = new GAMES[id]({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635, 37);
	game.start();
	game.update(1 / 60);
	return game;
}
const run = (game: Open, seconds: number) => {
	for (let i = 0; i < seconds * 60; i++) game.update(1 / 60);
};
/** The drawings of him a game shows now, and which way he looks. */
function shows(game: Open) {
	const paper = new Paper();
	game.draw(paper.getContext() as CanvasRenderingContext2D, 1, 1 / 60);
	const his = Object.entries(LINES).filter(([, lines]) => paper.lines.some(([d]) => d === lines.ink));
	return { poses: his.map(([name]) => name).join(' and '), side: Math.sign(paper.lines.find(([d]) => d === his[0]?.[1].ink)?.[1] ?? 0), paper };
}

test('every game shows Lofi once, also behind the start, pause and end screen', () => {
	// on his skis, on the ice and under his canopy he moves all the time: there he is our own drawing with joints
	const him = (game: Open) => [shows(game).poses, ...shows(game).paper.lines.filter(([d]) => d === PARTS.head.ink).map(() => 'our own')].filter(Boolean);
	const want: Record<GameId, string> = { runner: 'our own', slide: 'our own', stack: 'stand', glide: 'our own', hop: 'stand' };
	for (const id of GAME_IDS) {
		const game = play(id);
		for (const state of ['play', 'idle', 'paused', 'ending', 'over'] as const) {
			game.state = state;
			assert.deepEqual(him(game), [want[id]], `${id}, ${state}`);
		}
	}
});

test('Snowball Stack: he stands and looks at the tower, and lifts a Sui coin at a Perfect', () => {
	const game = play('stack');
	assert.deepEqual([shows(game).poses, shows(game).side], ['stand', 1]);
	game.cheer = 1;
	assert.equal(shows(game).poses, 'up and coin');
	run(game, 1);
	assert.equal(shows(game).poses, 'stand');
});

test('Iceberg Hop: he stands on the ice, and both hands go up in the air and in the water', () => {
	const game = play('hop');
	assert.equal(shows(game).poses, 'stand');
	game.pointerDown(0, 0);
	run(game, 0.2);
	assert.equal(shows(game).poses, 'stand', 'ready to jump');
	game.pointerUp();
	run(game, 0.1);
	assert.equal(shows(game).poses, 'up');
	const wet = play('hop');
	wet.fall('Splash!');
	run(wet, 0.5);
	assert.equal(shows(wet).poses, 'up');
});

test('Slippery Slope: he looks the way he last slid', () => {
	const game = play('slide');
	const him = () => yeti(shows(game).paper)!;
	for (const [dir, side] of [['left', -1], ['up', -1], ['right', 1], ['down', 1]] as const) {
		Object.assign(game, { x: 3, y: 4, budget: 9, anim: null });
		game.p.grid = game.p.grid.map((row: string[]) => row.map(() => 'ice'));
		game.p.coins = [];
		game.move(dir);
		game.update(1 / 60);
		assert.equal(him().way, side, `sliding ${dir}`);
		run(game, 1);
		assert.equal(him().way, side, `after sliding ${dir}`);
	}
});

test('Slippery Slope: when a puzzle is solved he lifts a Sui coin over his head, just as at a Perfect in Snowball Stack', () => {
	const [ice, tower] = [play('slide'), play('stack')];
	ice.win();
	tower.cheer = 1;
	/** How high he hops for his size, picture by picture, for as long as he has the coin. */
	const hops = (game: Open) => {
		const feet: number[] = [];
		let size = 1;
		for (; shows(game).poses === 'up and coin' && feet.length < 90; game.update(1 / 60)) {
			const [, scale, y] = shows(game).paper.lines.find(([d]) => d === LINES.up.ink)!;
			size = Math.abs(scale) * 20;
			feet.push(y);
		}
		return feet.map((y) => (Math.max(...feet) - y) / size);
	};
	const [his, there] = [hops(ice), hops(tower)];
	assert.equal(his.length, there.length);
	assert.ok(his.length > 45 && his.length < 55, `he has it for ${his.length} pictures`);
	his.forEach((up, i) => assert.ok(Math.abs(up - there[i]) < 0.3, `picture ${i}: ${up.toFixed(1)} up, and ${there[i].toFixed(1)} at the tower`));
	assert.ok(yeti(shows(ice).paper), 'then he stands on the ice as before');
	// he never holds anybody up: the first slide ends it
	ice.win();
	ice.p.grid = ice.p.grid.map((row: string[]) => row.map(() => 'ice'));
	ice.move('up');
	assert.ok(yeti(shows(ice).paper));
	// and so does a hint, whose arrow is where his coin is
	ice.win();
	ice.budget = 50;
	ice.useHint();
	assert.ok(ice.hint && yeti(shows(ice).paper));
});

test('Slippery Slope: on the top row he fits between the frame and the score', () => {
	const game = play('slide');
	game.y = 0;
	const { paper } = shows(game);
	const [, scale, , , , neck] = paper.stamps.find(([d]) => d === PARTS.head.ink)![1];
	// his neck is 96 units up, and the top of his head 21 more
	const head = neck - 117 * Math.abs(scale) * 20;
	// the frame starts 96 below the top of the 540 high layout, which is lifted 25 from the middle
	assert.ok(head >= (635 - 540) / 2 - 25 + 96, `his head is at ${head}`);
});

test('Snowball Stack: when a ball bursts where he stands, the heap covers his feet and his shade too', () => {
	const game = play('stack');
	const [x, ground] = [68, 470];
	const ball = { x, y: ground - 60, r: 42, a: 0, vx: 0, vy: 0, golden: false, sq: 0, glow: 0 };
	game.splat(ball);
	Object.assign(ball, { splat: 1 });
	const [heap, him] = [new Paper(), new Paper()];
	game.drawHeaps(heap.getContext(), [ball]);
	drawLofi(him.getContext() as CanvasRenderingContext2D, x, ground + 2, 0.95, { t: 0 });
	// how far it is from the lowest point up to a line under the ground
	const above = (paper: Paper) => apart({ txt: 'm'.repeat(999), x, y: ground + 100, size: 1, life: 1, col: '' }, paper);
	assert.ok(above(heap) <= above(him), `the heap ends ${above(heap).toFixed(1)} over the line, he ${above(him).toFixed(1)}`);
	const [, middle, , tall] = him.ovals[0];
	assert.ok(heap.reach()[3] + 2 >= middle + tall, `the heap ends at ${heap.reach()[3]}, his shade at ${middle + tall}`);
});
