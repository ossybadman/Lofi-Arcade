import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Joints } from '../src/games/lofi-figure.js';
import { SCENES } from '../src/games/slide-scenes.js';
import { SlipperySlope } from '../src/games/slide.js';
import { Slider } from '../src/games/slider.js';
import { Paper, standInBrowser } from './paper.js';

const heard: string[] = [];
const sfx = new Proxy({}, { get: (_, name) => () => heard.push(String(name)) });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Open = Record<string, any>;
type Dir = 'up' | 'down' | 'left' | 'right';
const DIRS: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** He stands on a board with nothing on it but one coin in a corner, and what he slides against `far` tiles this way. */
function onIce(dir: Dir, far: number) {
	standInBrowser();
	const game = new SlipperySlope({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(393, 852);
	game.start();
	const [dx, dy] = DIRS[dir];
	const [x, y] = [dx > 0 ? 0 : dx < 0 ? 6 : 3, dy > 0 ? 0 : dy < 0 ? 8 : 4];
	const grid: string[][] = game.p.grid.map((tiles: string[]) => tiles.map(() => 'ice'));
	const [sx, sy] = [x + dx * (far + 1), y + dy * (far + 1)];
	if (grid[sy]?.[sx]) grid[sy][sx] = 'rock';
	Object.assign(game, { x, y, budget: 20, texts: [], p: { ...game.p, grid, sx: x, sy: y, coins: [dx ? 0 : 2] } });
	return game;
}
/** Where he is on his way: how far he has come, in points. */
const gone = (game: Open) => {
	const { from, to, u } = game.anim;
	return Math.hypot(to.px - from.px, to.py - from.py) * u;
};
/** How far he comes in each picture, until he stands again. */
function slides(dir: Dir, far: number, rate: number) {
	const game = onIce(dir, far);
	game.move(dir);
	const steps: number[] = [];
	for (let at = 0; ; ) {
		game.update(1 / rate);
		const now = game.anim ? gone(game) : far * 44;
		steps.push(now - at);
		at = now;
		if (!game.anim) return steps;
	}
}
const WAYS: [Dir, number][] = [...[1, 2, 3, 4, 5, 6].flatMap((far): [Dir, number][] => [['left', far], ['right', far]]), ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((far): [Dir, number][] => [['up', far], ['down', far]])];

test('Slippery Slope: he sets off softly, slides on evenly and comes to rest softly, however far he goes and whichever way', () => {
	for (const [dir, far] of WAYS)
		for (const rate of [60, 120]) {
			const steps = slides(dir, far, rate);
			const top = Math.max(...steps);
			const who = `${far} ${dir} at ${rate}`;
			assert.ok(steps.every((step) => step >= 0), `${who}: he never goes back`);
			assert.ok(steps[0] < top * 0.25 && steps.at(-1)! < top * 0.25, `${who}: the first picture ${steps[0].toFixed(1)}, the last ${steps.at(-1)!.toFixed(1)}, the fastest ${top.toFixed(1)}`);
			const change = Math.max(...steps.slice(1).map((step, i) => Math.abs(step - steps[i])));
			assert.ok(change < top * 0.36, `${who}: from one picture to the next his speed changes by ${((change / top) * 100).toFixed(0)} percent`);
		}
});

test('Slippery Slope: he is never slow and never too fast to follow, and just as fast on every screen', () => {
	for (const [dir, far] of WAYS) {
		const [slow, fast] = [60, 120].map((rate) => slides(dir, far, rate).length / rate);
		assert.ok(slow > 0.16 && slow < 0.72, `${far} ${dir}: ${slow.toFixed(2)} s`);
		assert.ok(Math.abs(slow - fast) < 0.02, `${far} ${dir}: ${slow.toFixed(3)} s and ${fast.toFixed(3)} s`);
		assert.ok(Math.max(...slides(dir, far, 60)) * 60 < 760, `${far} ${dir}: his top speed`);
	}
	const [one, three, eight] = [1, 3, 8].map((far) => slides('up', far, 60).length);
	assert.ok(one < three && three < eight, 'a longer way takes longer');
});

test('Slippery Slope: his track grows with him and never runs ahead of him', () => {
	for (const [dir, far] of [['up', 6], ['right', 5], ['down', 3], ['left', 2]] as [Dir, number][]) {
		const game = onIce(dir, far);
		game.move(dir);
		const [dx, dy] = DIRS[dir];
		const { from } = game.anim;
		for (let i = 0; game.anim && i < 80; i++) {
			const screen = new Paper();
			game.draw(screen.getContext(), 1);
			const him = gone(game);
			// both lines of the track start where he did, 5 to each side of his way
			const track = screen.straight.filter(([x0, y0, x1, y1]) => (dx ? y0 === y1 && x0 === from.px : x0 === x1 && y0 === from.py + 14) && Math.abs(dx ? y0 - from.py - 14 : x0 - from.px) === 5);
			assert.equal(track.length, 2, 'his track is there');
			for (const [x0, y0, x1, y1] of track) assert.ok(Math.abs((x1 - x0) * dx + (y1 - y0) * dy - him) < 0.01, `${dir}: the track is ${((x1 - x0) * dx + (y1 - y0) * dy).toFixed(0)} long, and he has come ${him.toFixed(0)}`);
			game.update(1 / 60);
		}
	}
});

test('Slippery Slope: a swipe while he slides counts as soon as he stands, one of them, and never for the next puzzle', () => {
	const game = onIce('up', 4);
	game.move('up');
	for (let i = 0; i < 6; i++) game.update(1 / 60);
	game.pointerDown(200, 400);
	game.pointerUp(320, 410);
	assert.equal(game.moves, 1, 'he is still on his way');
	while (game.anim?.dir === 'up') game.update(1 / 60);
	assert.deepEqual([game.moves, game.anim?.dir], [2, 'right'], 'and then he goes there');
	while (game.anim) game.update(1 / 60);
	game.update(1 / 60);
	assert.deepEqual([game.moves, game.anim], [2, null], 'only once');

	// the last of two is the one that counts, and a key works like a swipe
	const other = onIce('up', 4);
	other.keyDown('ArrowUp');
	other.update(1 / 60);
	other.keyDown('ArrowRight');
	other.keyDown('ArrowRight', true);
	other.keyDown('ArrowLeft');
	other.keyDown('ArrowLeft', true);
	while (other.anim?.dir === 'up') other.update(1 / 60);
	assert.equal(other.anim.dir, 'left');
	while (other.anim) other.update(1 / 60);
	other.keyDown('ArrowLeft', true);
	assert.deepEqual([other.moves, other.anim], [2, null], 'a key that is held down slides him once');

	// a puzzle he has just solved takes the swipe with it, and so does a pause
	const door = onIce('up', 4);
	Object.assign(door.p, { coins: [] });
	door.p.grid[4][3] = 'exit';
	door.move('up');
	door.update(1 / 60);
	door.move('left');
	const { level } = door;
	for (let i = 0; i < 60; i++) door.update(1 / 60);
	assert.deepEqual([door.level, door.moves, door.anim], [level + 1, 0, null]);
	const paused = onIce('up', 4);
	paused.move('up');
	paused.update(1 / 60);
	paused.move('left');
	paused.releaseInput();
	for (let i = 0; i < 60; i++) paused.update(1 / 60);
	assert.deepEqual([paused.moves, paused.anim], [1, null]);
});

/** How he holds himself in every picture of a slide and of the second after it. */
function holds(dir: Dir, far: number, rate = 60) {
	const game = onIce(dir, far);
	const him = game.him as Slider;
	const seen: { joints: Joints; arms: number; slides: boolean }[] = [];
	const look = () => seen.push({ joints: him.joints(), arms: him.arms()[0].lift, slides: !!game.anim });
	look();
	game.move(dir);
	for (let i = 0; i < 100 * (rate / 60); i++) {
		game.update(1 / rate);
		look();
	}
	return seen;
}
const points = (j: Joints) => [j.top, j.chest, j.pelvis, ...j.legs.flatMap((l) => [l.hip, l.knee, l.foot, l.toe])];
const apart = (a: Joints, b: Joints) => Math.max(...points(a).map((p, i) => Math.hypot(p[0] - points(b)[i][0], p[1] - points(b)[i][1])));

test('Slippery Slope: his body goes along up and down as it does to the sides, and he stands still again after it', () => {
	const most: Record<string, number> = {};
	for (const [dir, far] of [['up', 1], ['up', 5], ['down', 1], ['down', 5], ['left', 1], ['left', 5], ['right', 1], ['right', 5]] as [Dir, number][]) {
		const seen = holds(dir, far);
		const [still] = seen;
		most[`${dir} ${far}`] = Math.max(...seen.map(({ joints }) => apart(joints, still.joints)));
		assert.ok(most[`${dir} ${far}`] > (far > 1 ? 6 : 3), `${dir} ${far}: he moves by ${most[`${dir} ${far}`].toFixed(1)}`);
		assert.ok(Math.max(...seen.map(({ arms }) => arms)) > (far > 1 ? 0.3 : 0.15), `${dir} ${far}: his arms keep his balance`);
		assert.ok(apart(seen.at(-1)!.joints, still.joints) < 0.3, `${dir} ${far}: he stands still again`);
		for (const [i, { joints }] of seen.slice(1).entries()) assert.ok(apart(joints, seen[i].joints) < 4, `${dir} ${far}, picture ${i + 1}: he moves by ${apart(joints, seen[i].joints).toFixed(1)} at once`);
	}
	// to the left he goes as to the right
	assert.ok(Math.abs(most['left 5'] - most['right 5']) < 0.5);
});

test('Slippery Slope: while he slides his knees never bend to the side, and his feet stay on the ice', () => {
	for (const dir of ['up', 'down'] as Dir[])
		for (const { joints } of holds(dir, 5)) {
			const [left, right] = joints.legs;
			assert.ok(Math.abs(left.knee[0] + right.knee[0]) < 0.01 && Math.abs(left.foot[0] + right.foot[0]) < 0.01, 'both sides are alike');
			assert.ok(-left.knee[0] < 14, `his knee is ${-left.knee[0]} out`);
			assert.ok(Math.abs(left.foot[1] + 9.5) < 0.01, 'his feet stay down');
		}
});

test('Slippery Slope: the next scene is painted while he stands still in one of the three puzzles before it, never while he slides and not at the door', () => {
	const game = onIce('up', 8);
	let [painted, moved] = [0, 0];
	/** what is drawn of the next scene in this picture, and in which pictures that was */
	let [paper, parts, frame] = [new Paper(), [] as string[], 0];
	const tries: { parts: string; at: number }[] = [];
	const drew = (what: unknown) => paper.pictures.some(([one]) => one === what);
	const draws = (what: string) => parts.push(drew(game.bg) ? `${what} over the land that is there now` : what);
	const { bg, live, block, heart, button, door } = SCENES[1];
	SCENES[1].bg = (...by) => (painted++, bg(...by));
	SCENES[1].live = (...by) => (moved++, draws('moves'), live?.(...by));
	// the rest of a scene is how things look: whoever draws them asks for it
	for (const [name, look] of Object.entries({ block, heart, button, door })) Object.defineProperty(SCENES[1], name, { configurable: true, get: () => (draws(name), look) });
	const pass = (secs: number, until = () => false) => {
		for (let i = 0; i < secs * 60 && !until(); i++) {
			game.update(1 / 60);
			[paper, parts] = [new Paper(), []];
			game.draw(paper.getContext(), i / 60);
			if (game.ahead && drew(game.ahead.bg)) parts.push('land');
			if (parts.length) tries.push({ parts: [...new Set(parts)].join(', '), at: frame });
			frame++;
		}
	};
	try {
		game.level = 6;
		pass(2);
		assert.equal(painted, 0, 'not four puzzles ahead');
		game.level = 7;
		game.still = 0;
		game.move('up');
		pass(2, () => !game.anim);
		assert.equal(painted, 0, 'not while he slides');
		game.pointerDown(100, 100);
		pass(1);
		assert.equal(painted, 0, 'and not under a finger');
		game.pointerUp();
		pass(3);
		assert.deepEqual([painted, moved], [1, 1], 'but while he stands, and what moves in it is tried out once');
		// all of it is drawn once, a part at a time, and each part lies under the land that is there now
		assert.deepEqual(tries.map((one) => one.parts), ['land', 'moves', 'block', 'door, heart, button']);
		tries.slice(1).forEach(({ at }, i) => assert.ok(at - tries[i].at >= 0.4 * 60, 'with a pause between two parts'));
		pass(1);
		game.level = 10;
		pass(1);
		assert.deepEqual([painted, game.bgOf.scene], [1, SCENES[1]], 'and it is there at once');
	} finally {
		for (const [name, value] of Object.entries({ bg, live, block, heart, button, door })) Object.defineProperty(SCENES[1], name, { configurable: true, enumerable: true, writable: true, value });
	}
});

test('no light starts with a ring, because the first one of a page holds up the picture for a tenth of a second in Chrome', () => {
	const folder = new URL('../src/games/', import.meta.url);
	const rings = [...readdirSync(folder), '../../public/privacy.html'].flatMap((file) => [...readFileSync(new URL(file, folder), 'utf8').matchAll(/createRadialGradient\((.+)\);/g)].map(([, by]) => [file, by.split(', ')[2], by])).filter(([, from]) => from !== '0');
	// the snowballs of Snowball Stack are in its menu from the first picture on
	assert.deepEqual(rings.map(([file]) => file), ['stack.ts', 'stack.ts'], rings.map(([file, , by]) => `${file}: ${by}`).join('\n'));
});
