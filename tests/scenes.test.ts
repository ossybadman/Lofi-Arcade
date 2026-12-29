import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawDoor } from '../src/games/slide-blocks.js';
import { CELL, GC, GR, type Cell } from '../src/games/slide-grid.js';
import { FOOT, paintBoard, SCENES, sceneAt } from '../src/games/slide-scenes.js';
import { Paper, standInBrowser } from './paper.js';

standInBrowser();
type C = CanvasRenderingContext2D;
const drawn = (paint: (c: C) => void) => {
	const paper = new Paper();
	paint(paper.getContext() as C);
	return paper;
};
/** How far something reaches: left, top, right and bottom. Half its line counts too. */
const reach = (paper: Paper) => {
	const all = [
		...paper.pens.flatMap(({ loops, width }) => loops.flat().flatMap(([x, y]) => [[x - width / 2, y - width / 2], [x + width / 2, y + width / 2]])),
		...paper.ovals.flatMap(([x, y, rx, ry]) => [[x - rx, y - ry], [x + rx, y + ry]]),
		...paper.traced.flat(),
	];
	const [xs, ys] = [all.map(([x]) => x), all.map(([, y]) => y)];
	return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
};
/** How bright a color is, from 0 to 255. */
const bright = (color: string) => {
	const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
	return 0.3 * r + 0.59 * g + 0.11 * b;
};
const ICE: Cell[][] = Array.from({ length: GR }, () => Array<Cell>(GC).fill('ice'));
/** Every look a tile can give the thing on it. */
const LOOKS = [0, 1, 2, 3];

test('ten scenes, ten puzzles in each, and the last one stays from puzzle 100 on', () => {
	assert.equal(SCENES.length, 10);
	assert.equal(new Set(SCENES.map(({ name }) => name)).size, 10);
	for (let level = 0; level < 130; level++) assert.equal(sceneAt(level), SCENES[Math.min(9, Math.floor(level / 10))], `puzzle ${level + 1}`);
});

test('the day goes by: light skies first, the night at the end', () => {
	const skies = SCENES.map((scene) => bright(drawn((c) => scene.bg(c, 1130, 635, 30)).stops[0]));
	const [day, evening] = [skies.slice(0, 6), skies.slice(6)];
	assert.ok(Math.min(...day) > Math.max(...evening), skies.map(Math.round).join(' '));
	// the evening gets darker with every scene
	evening.slice(1).forEach((sky, i) => assert.ok(sky <= evening[i], skies.map(Math.round).join(' ')));
});

test('the rays of the rising sun never end in the sky, on a tall phone neither', () => {
	for (const [vw, vh] of [[1130, 635], [956, 440], [768, 1024], [440, 894], [320, 568]]) {
		const rays = drawn((c) => SCENES[0].bg(c, vw, vh, 30)).shapes.filter(({ color }) => color === 'rgba(255,246,214,.16)');
		assert.equal(rays.length, 9);
		for (const { loops: [[[x, y], [ax, ay], [bx, by]]] } of rays) {
			const [long, far] = [Math.hypot((ax + bx) / 2 - x, (ay + by) / 2 - y), Math.max(Math.hypot(x, y), Math.hypot(vw - x, y))];
			assert.ok(long > far, `${vw} by ${vh}: a ray is ${Math.round(long)} long, and a corner is ${Math.round(far)} away`);
		}
	}
});

test('the snow of the glacier is whole: its edge is the only line drawn on it', () => {
	const glacier = SCENES.find(({ name }) => name === 'Glacier')!;
	assert.deepEqual(drawn((c) => glacier.bg(c, 1130, 635, 30)).pens.map(({ color }) => color), ['#9fd3ee']);
});

test('no two scenes have the same thing in his way, and it always stays on its tile', () => {
	const seen = new Map<string, string>();
	for (const { name, block } of SCENES) {
		for (const look of LOOKS) {
			const { left, top, right, bottom } = reach(drawn((c) => block(c, 0, 0, look)));
			const room = `${name}, look ${look}: ${[left, top, right, bottom].map((v) => v.toFixed(1)).join(' ')}`;
			assert.ok(left >= -CELL / 2 && right <= CELL / 2, room);
			assert.ok(top >= -CELL / 2 - FOOT && bottom <= CELL / 2 - FOOT, room);
			// big enough to see at once that it stops him
			assert.ok(right - left > 24 && bottom - top > 24, room);
		}
		const { pens, traced } = drawn((c) => block(c, 0, 0, 0));
		const shape = JSON.stringify([pens.map(({ loops }) => loops), traced]);
		assert.ok(!seen.has(shape), `${name} has what ${seen.get(shape)} has`);
		seen.set(shape, name);
	}
});

test('every scene has tiles, buttons and a door of its own', () => {
	const tiles = SCENES.map((scene) => (paintBoard(scene, 1, ICE) as unknown as Paper).stops.join());
	assert.equal(new Set(tiles).size, 10);
	assert.equal(new Set(SCENES.map(({ button }) => button.on.join())).size, 10);
	assert.equal(new Set(SCENES.map(({ door }) => JSON.stringify(door))).size, 10);
});

test('the board draws one thing for every rock, each on its own tile', () => {
	const grid = ICE.map((row, y) => row.map((cell, x): Cell => ((x + y) % 3 ? cell : 'rock')));
	const rocks = grid.flat().filter((cell) => cell === 'rock').length;
	for (const scene of SCENES) {
		const at: string[] = [];
		paintBoard({ ...scene, block: (_, x, y) => void at.push(`${x} ${y}`) }, 1, grid);
		assert.equal(new Set(at).size, rocks, scene.name);
	}
});

test('the door says how many coins it still wants, and nothing once it is open', () => {
	const words = (open: number, left: number) => drawn((c) => drawDoor(c, 0, 0, { open, left, t: 0, look: SCENES[0].door })).words;
	for (const left of [3, 2, 1]) assert.deepEqual(words(0, left), [String(left)]);
	// not even a zero while it swings open
	for (const open of [0, 0.1, 0.3, 1]) assert.deepEqual(words(open, 0), []);
});

test('the two wings of the door swing aside, and the light comes out', () => {
	const { door } = SCENES[2];
	const at = (open: number) => drawn((c) => drawDoor(c, 0, 0, { open, left: 0, t: 0, look: door }));
	const wide = (open: number) => {
		const xs = at(open).shapes.filter(({ color }) => color === door.wood).flatMap(({ loops }) => loops.flat().map(([x]) => x));
		return xs.length ? [Math.min(...xs.map(Math.abs)), Math.max(...xs.map(Math.abs))] : [];
	};
	const [shut, half, open] = [0, 0.5, 1].map(wide);
	assert.ok(shut[0] < 1, 'shut: they meet in the middle');
	assert.ok(half[0] > shut[0] + 2 && open[0] > half[0] + 2, `${shut} / ${half} / ${open}`);
	assert.ok(open[0] > 8, `open: ${open[0].toFixed(1)} from the middle, room for him in between`);
	const light = (open: number) => at(open).stops.filter((color) => color.startsWith('rgba(255,')).length;
	assert.ok(light(1) > light(0), 'light comes out of it');
});

test('the door is as wide as its tile and only a little taller, so in the top row it stays in the frame', () => {
	for (const { name, door } of SCENES)
		for (const open of [0, 0.5, 1]) {
			const { pens } = drawn((c) => drawDoor(c, 0, 0, { open, left: 3, t: 0, look: door }));
			const all = pens.flatMap(({ loops }) => loops.flat());
			const [xs, ys] = [all.map(([x]) => Math.abs(x)), all.map(([, y]) => y)];
			assert.ok(Math.max(...xs) <= CELL / 2, name);
			assert.ok(Math.min(...ys) >= -CELL / 2 - FOOT - 8 && Math.max(...ys) <= CELL / 2 - FOOT, `${name}: from ${Math.min(...ys).toFixed(1)} to ${Math.max(...ys).toFixed(1)}`);
		}
});
