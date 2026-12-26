import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BlizzardGlide } from '../src/games/glide';

const host = { sfx: { hit() {} }, onOver() {} } as never;
/** The parts of a run the tests look at, which the game keeps private. */
interface Inside {
	t: number;
	y: number;
	vy: number;
	lx: number;
	dist: number;
	speed: number;
	travelled: number;
	holding: boolean;
	items: { x: number; fromTop: boolean; len: number }[];
	wallAt(wx: number): { top: number; bot: number };
	metres(): number;
}
const inside = (g: BlizzardGlide) => g as unknown as Inside;

/** Logical sizes of the same phone held upright and sideways. */
const UPRIGHT = [424, 721] as const;
const SIDEWAYS = [1457, 635] as const;

/** Play for `secs`, holding Lofi in the middle of the cave so the run only ends if something is unfair. */
function fly(g: BlizzardGlide, secs: number) {
	const s = inside(g);
	for (let i = 0; i < secs * 60; i++) {
		const w = s.wallAt(s.dist + s.lx + 20);
		s.y = (w.top + w.bot) / 2;
		s.vy = 0;
		s.items = [];
		g.update(1 / 60);
	}
}

test('Blizzard Glide: turning the phone mid run keeps Lofi at the same spot in the cave', () => {
	for (const [from, to] of [[UPRIGHT, SIDEWAYS], [SIDEWAYS, UPRIGHT]]) {
		// early in the opening, just after it, and after the cave behind has been trimmed (past 8000 px)
		for (const secs of [0.5, 2, 5, 20, 38]) {
			const g = new BlizzardGlide(host);
			const s = inside(g);
			g.resize(from[0], from[1]);
			g.start();
			fly(g, secs);
			assert.equal(g.state, 'play', `the run is still going after ${secs} s`);
			const here = s.wallAt(s.dist + s.lx);
			const ahead = s.wallAt(s.dist + s.lx + 300);
			const metres = s.metres();
			g.resize(to[0], to[1]);
			assert.deepEqual(s.wallAt(s.dist + s.lx), here, `same walls around Lofi at ${secs} s`);
			assert.deepEqual(s.wallAt(s.dist + s.lx + 300), ahead, `same walls ahead at ${secs} s`);
			assert.equal(s.metres(), metres, `same score at ${secs} s`);
			g.update(1 / 60);
			assert.equal(g.state, 'play', `no crash from turning at ${secs} s`);
		}
	}
});

test('Blizzard Glide: the cave keeps narrowing on a long flight and never springs open again', () => {
	const g = new BlizzardGlide(host);
	const s = inside(g);
	g.resize(UPRIGHT[0], UPRIGHT[1]);
	g.start();
	let narrowest = Infinity;
	// long enough for the cave behind Lofi to be trimmed several times
	for (let i = 0; i < 90; i++) {
		fly(g, 1);
		const w = s.wallAt(s.dist + s.lx);
		const gap = w.bot - w.top;
		assert.ok(gap < narrowest + 1, `no wider again at ${s.metres()} m`);
		narrowest = Math.min(narrowest, gap);
	}
});

test('Blizzard Glide: W climbs with and without Caps Lock', () => {
	for (const key of ['w', 'W', 'ArrowUp', ' ', 'Enter']) {
		const g = new BlizzardGlide(host);
		g.start();
		assert.equal(g.keyDown(key), true, `${key} is used by the game`);
		assert.equal(inside(g).holding, true, `${key} climbs`);
		g.keyUp(key);
		assert.equal(inside(g).holding, false, `letting go of ${key} dives`);
	}
});
