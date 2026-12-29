import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pace } from '../src/lib/pace.js';

/** The time a game gets for each frame, and how far that is from real time at most. */
function run(frame: (i: number) => number, count = 900) {
	const pace = new Pace();
	const given: number[] = [];
	let [real, game, off] = [0, 0, 0];
	for (let i = 0; i < count; i++) {
		const raw = frame(i);
		given.push(pace.next(raw));
		real += raw;
		game += given[i];
		off = Math.max(off, Math.abs(game - real));
	}
	return { given, off, game, real };
}
/** A screen that says the time in whole milliseconds, as phones do. */
const whole = (rate: number) => (i: number) => (Math.round(((i + 1) * 1000) / rate) - Math.round((i * 1000) / rate)) / 1000;

test('the games keep real time on every screen, whatever frames it drops', () => {
	const screens: Record<string, (i: number) => number> = {
		'60 a second': () => 1 / 60,
		'60 a second in whole milliseconds': whole(60),
		'120 a second in whole milliseconds': whole(120),
		'90 a second': whole(90),
		'one frame in ten dropped': (i) => (i % 10 === 9 ? 2 : 1) / 60,
		'one frame in four dropped': (i) => (i % 4 === 3 ? 2 : 1) / 60,
		'every other frame dropped': (i) => (i % 2 ? 2 : 1) / 60,
		'30 a second to save power': () => 1 / 30,
		'from 120 to 60': (i) => (i < 300 ? 1 / 120 : 1 / 60),
	};
	for (const [name, frame] of Object.entries(screens)) {
		const { off, game, real } = run(frame);
		assert.ok(off < 0.012, `${name}: up to ${(off * 1000).toFixed(0)} ms off, ${((game / real - 1) * 100).toFixed(1)} percent too fast`);
	}
});

test('steady frames are all as long as each other, though a phone says they are not', () => {
	for (const [name, rate, frame] of [
		['60', 60, whole(60)],
		['120', 120, whole(120)],
		['60 that shake by 2 ms', 60, (i: number) => 1 / 60 + (i % 2 ? 0.002 : -0.002)],
		['60 with one dropped now and then', 60, (i: number) => (i % 50 === 49 ? 2 : 1) / 60],
	] as [string, number, (i: number) => number][]) {
		const { given } = run(frame);
		for (const dt of given.slice(60).filter((dt) => dt < 1.5 / rate)) assert.ok(Math.abs(dt - 1 / rate) < 0.0006, `${name}: a frame of ${(dt * 1000).toFixed(2)} ms`);
	}
});

test('a slow frame keeps its real length, and after a long stall nothing jumps far', () => {
	const pace = new Pace();
	for (let i = 0; i < 60; i++) pace.next(1 / 60);
	assert.ok(Math.abs(pace.next(0.035) - 0.035) < 0.001);
	assert.ok(pace.next(4) <= 0.05);
	assert.ok(Math.abs(pace.next(1 / 60) - 1 / 60) < 0.001, 'and then it goes on as before');
});
