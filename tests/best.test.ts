import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestLine } from '../src/lib/best.js';

test('every game shows a best on the menu, 0 until it is played', () => {
	assert.equal(bestLine(2844, false), 'Best 2,844');
	assert.equal(bestLine(0, false), 'Best 0');
});

test('a signed in player never reads 0 while their best is still on its way', () => {
	assert.equal(bestLine(0, true).trim(), '');
	assert.equal(bestLine(2844, true), 'Best 2,844');
});
