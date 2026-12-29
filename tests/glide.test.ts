import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BlizzardGlide } from '../src/games/glide';

const host = { sfx: { hit() {} }, onOver() {} } as never;
/** The parts of a run the tests look at, which the game keeps private. */
interface Inside {
	t: number;
	y: number;
	lx: number;
	dist: number;
	traveled: number;
	holding: boolean;
	items: { x: number; fromTop: boolean; len: number; w: number }[];
	flagX: number;
	wallAt(wx: number): { top: number; bot: number };
	meters(): number;
}
const inside = (g: BlizzardGlide) => g as unknown as Inside;

/** Logical sizes of the same phone held upright and sideways. */
const UPRIGHT = [424, 721] as const;
const SIDEWAYS = [1457, 635] as const;
const COMPUTER = [1130, 635] as const;
const VIEWS = [UPRIGHT, SIDEWAYS, COMPUTER];

/** A run that has just begun. */
function begin(view: readonly [number, number], best = 0) {
	const g = new BlizzardGlide(host);
	g.resize(...view);
	g.best = best;
	g.start();
	return { g, s: inside(g) };
}
/** How far into the cave he is. */
const place = (s: Inside) => s.dist + s.traveled + s.lx;

/** Play for `secs`, holding Lofi in the middle of the cave so the run only ends if something is unfair. */
function fly(g: BlizzardGlide, secs: number) {
	const s = inside(g);
	for (let i = 0; i < secs * 60; i++) {
		const w = s.wallAt(s.dist + s.lx + 20);
		s.y = (w.top + w.bot) / 2;
		s.items = [];
		g.update(1 / 60);
	}
}

test('Blizzard Glide: turning the phone mid run keeps Lofi at the same spot in the cave', () => {
	for (const [from, to] of [[UPRIGHT, SIDEWAYS], [SIDEWAYS, UPRIGHT]]) {
		// early in the opening, late in it, just after it, and after the cave behind has been trimmed (past 8000 px)
		for (const secs of [0.5, 2, 5, 12, 20, 45]) {
			const g = new BlizzardGlide(host);
			const s = inside(g);
			g.resize(from[0], from[1]);
			g.start();
			fly(g, secs);
			assert.equal(g.state, 'play', `the run is still going after ${secs} s`);
			const here = s.wallAt(s.dist + s.lx);
			const ahead = s.wallAt(s.dist + s.lx + 300);
			const meters = s.meters();
			g.resize(to[0], to[1]);
			assert.deepEqual(s.wallAt(s.dist + s.lx), here, `same walls around Lofi at ${secs} s`);
			assert.deepEqual(s.wallAt(s.dist + s.lx + 300), ahead, `same walls ahead at ${secs} s`);
			assert.equal(s.meters(), meters, `same score at ${secs} s`);
			g.update(1 / 60);
			assert.equal(g.state, 'play', `no crash from turning at ${secs} s`);
		}
	}
});

test('Blizzard Glide: he sets off gently on every screen, and is as fast as ever after a minute', () => {
	for (const view of VIEWS) {
		const { g, s } = begin(view);
		let speed = 0;
		for (let i = 0; i < 60 * 60; i++) {
			const [was, x] = [place(s), s.lx];
			fly(g, 1 / 60);
			const now = (place(s) - was) * 60;
			const said = `${view[0]} wide, ${(i / 60).toFixed(2)} s: ${now.toFixed(0)}`;
			assert.ok(now - speed < 4 && now - speed > -1, `no jump, ${said} after ${speed.toFixed(0)}`);
			if (i < 6) assert.ok(now < 10, said);
			if (i < 60 * 5) assert.ok(now < 160, said);
			if (i === 60) assert.ok(now > 130, `and he is on his way after a second, ${said}`);
			// the view follows him: on the screen he is never faster than in the cave, and never goes back
			const across = (s.lx - x) * 60;
			assert.ok(across >= 0 && across < now + 0.01, `${said}, and ${across.toFixed(0)} on the screen`);
			if (i === 60 * 11) assert.equal(s.lx, view[0] / 2, 'he flies in the middle now');
			speed = now;
		}
		assert.ok(Math.abs(speed - 310) < 0.01, `${speed} at the end`);
	}
});

test('Blizzard Glide: until the player takes hold he only sinks softly', () => {
	for (const view of VIEWS) {
		const { g, s } = begin(view);
		let secs = 0;
		while (g.state === 'play' && secs < 20) {
			const y = s.y;
			g.update(1 / 60);
			secs += 1 / 60;
			const down = (s.y - y) * 60;
			if (g.state === 'play') assert.ok(down >= 0 && down < 40, `${down} at ${secs} s`);
		}
		assert.ok(secs > 4 && secs < 9, `on the floor after ${secs} s`);
	}
});

/** A flight through open air that is `t` seconds old. `go` flies on and gives how fast he goes down in every frame, in pixels a second. */
function open(t: number) {
	const { g, s } = begin(COMPUTER);
	s.t = t;
	s.wallAt = () => ({ top: -9000, bot: 9000 });
	const go = (secs: number) =>
		Array.from({ length: Math.round(secs * 60) }, () => {
			const y = s.y;
			s.items = [];
			g.update(1 / 60);
			return (s.y - y) * 60;
		});
	return { g, s, go };
}
/** In the first second of a run, some seconds in, and at full speed. */
const WHEN = [0.2, 8, 70];

test('Blizzard Glide: he answers at once when the player takes hold and lets go, at every speed', () => {
	for (const t of WHEN) {
		const { g, go } = open(t);
		g.pointerDown();
		assert.ok(go(0.2).at(-1)! < -40, `up a moment after the press, ${t} s into the run`);
		go(1);
		g.pointerUp();
		assert.ok(go(0.3).at(-1)! > 0, `and down a moment after letting go, ${t} s into the run`);
	}
});

test('Blizzard Glide: up and down are smooth: no push comes or goes at once, whatever the player does', () => {
	for (const t of WHEN) {
		const { g, go } = open(t);
		const film = go(0.3);
		for (const secs of [0.7, 0.1, 0.4, 0.05, 1.2, 0.25]) {
			g.pointerDown();
			film.push(...go(secs));
			g.pointerUp();
			film.push(...go(secs * 1.3));
		}
		const push = film.slice(1).map((v, i) => (v - film[i]) * 60);
		const jolt = Math.max(...push.slice(1).map((a, i) => Math.abs(a - push[i])));
		assert.ok(jolt < 700, `the push changes by ${jolt.toFixed(0)} in one frame, ${t} s into the run`);
	}
});

test('Blizzard Glide: he goes up as he goes down, and no steeper while it is slow', () => {
	for (const t of WHEN) {
		const { g, s, go } = open(t);
		g.pointerDown();
		const up = -Math.min(...go(1.5));
		g.pointerUp();
		const down = Math.max(...go(1.5));
		assert.ok(Math.abs(up / down - 1) < 0.05, `${up.toFixed(0)} up and ${down.toFixed(0)} down, ${t} s into the run`);
		const was = place(s);
		go(1 / 60);
		const steep = down / ((place(s) - was) * 60);
		assert.ok(steep > 0.85 && steep < 1.25, `${steep.toFixed(2)} times as fast down as forward, ${t} s into the run`);
	}
});

test('Blizzard Glide: he flies the same way on every screen, however many pictures it shows in a second', () => {
	const ways = [60, 90, 120].map((hz) => {
		const { g, s } = open(4);
		const go = (secs: number) => {
			for (let i = 0; i < Math.round(secs * hz); i++) {
				s.items = [];
				g.update(1 / hz);
			}
		};
		for (const secs of [0.5, 0.3, 0.8]) {
			g.pointerDown();
			go(secs);
			g.pointerUp();
			go(secs);
		}
		return s.y;
	});
	for (const y of ways) assert.ok(Math.abs(y - ways[0]) < 3, `${ways.map((w) => w.toFixed(1))}`);
});

test('Blizzard Glide: the cave is calm for the first seconds, and no icicle is in sight before the run', () => {
	for (const view of VIEWS) for (let run = 0; run < 12; run++) {
		const { g, s } = begin(view);
		for (const it of s.items) assert.ok(it.x - it.w / 2 > view[0], `an icicle at ${it.x}`);
		const [first] = s.items;
		const x = first.x + s.traveled;
		let secs = 0;
		while (place(s) < x) {
			fly(g, 1 / 60);
			secs += 1 / 60;
		}
		assert.ok(secs > 5 && secs < 14, `${view[0]} wide: the first icicle after ${secs.toFixed(1)} s`);
	}
});

test('Blizzard Glide: he is over the flag when his meters reach the best, however short that was', () => {
	for (const view of VIEWS) for (const best of [2, 9, 30, 90]) {
		const { g, s } = begin(view, best);
		while (s.meters() < best) fly(g, 1 / 60);
		assert.ok(Math.abs(s.flagX - s.dist - s.lx) < 6, `best ${best}, ${view[0]} wide: ${s.flagX - s.dist - s.lx} from it`);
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
		assert.ok(gap < narrowest + 1, `no wider again at ${s.meters()} m`);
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
