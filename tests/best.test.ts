import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { bestLine, keepBest, readBest } from '../src/lib/best.js';

const kept = new Map<string, string>();
beforeEach(() => {
	kept.clear();
	Object.assign(globalThis, { localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) } });
});
const [OSSY, BADMAN] = ['0xc381', '0xb3d7'];

test('every game shows a best on the menu, 0 until it is played', () => {
	assert.equal(bestLine(2844, false), 'Best 2,844');
	assert.equal(bestLine(0, false), 'Best 0');
});

test('a signed in player never reads 0 while their best is still on its way', () => {
	assert.equal(bestLine(0, true).trim(), '');
	assert.equal(bestLine(2844, true), 'Best 2,844');
});

test('a new account has no best yet, whoever played in this browser before', () => {
	keepBest('slide', 260, OSSY);
	keepBest('slide', 90, undefined);
	assert.equal(readBest('slide', BADMAN), 0);
	keepBest('slide', 12, BADMAN);
	assert.deepEqual([OSSY, undefined, BADMAN].map((who) => readBest('slide', who)), [260, 90, 12]);
});

test('a best is only ever beaten, and every game has its own', () => {
	keepBest('hop', 40, OSSY);
	keepBest('hop', 31, OSSY);
	assert.equal(readBest('hop', OSSY), 40);
	keepBest('hop', 41, OSSY);
	assert.equal(readBest('hop', OSSY), 41);
	assert.equal(readBest('glide', OSSY), 0);
});

test('the bests that were kept before are those of whoever plays signed out', () => {
	kept.set('lofi-best-runner', '1234');
	assert.equal(readBest('runner', undefined), 1234);
	assert.equal(readBest('runner', OSSY), 0);
});

test('a browser that keeps nothing still lets everyone play', () => {
	const no = () => {
		throw new Error('storage is off');
	};
	Object.assign(globalThis, { localStorage: { getItem: no, setItem: no } });
	keepBest('stack', 9, OSSY);
	assert.equal(readBest('stack', OSSY), 0);
});
