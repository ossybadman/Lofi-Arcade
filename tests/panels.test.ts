/** What is open over the game: how it closes, and what the leaderboard says until it has scores to show. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { boardNote } from '../src/lib/board-note.js';
import { whenLeft } from '../src/lib/leave.js';

const ready = { isLoading: false, isError: false };
const loading = { isLoading: true, isError: false };
const failed = { isLoading: false, isError: true };

test('the leaderboard says it is loading from the first moment, also while it still asks Sui where to look', () => {
	assert.equal(boardNote(loading, ready, 0), 'Loading…');
	assert.equal(boardNote(ready, loading, 0), 'Loading…');
	assert.equal(boardNote(ready, ready, 0), 'No scores yet.');
	assert.equal(boardNote(ready, ready, 3), '');
});

test('the leaderboard says what it could not reach, and keeps the scores it already has', () => {
	assert.match(boardNote(failed, ready, 0), /Sui/);
	assert.match(boardNote(ready, failed, 0), /Walrus/);
	assert.match(boardNote(failed, ready, 3), /Sui/);
});

test('a click outside or Escape closes what is open, and that Escape does not start a paused run', () => {
	const page = new EventTarget();
	Object.assign(globalThis, { window: page });
	let closed = 0;
	const stop = whenLeft((el) => (el as unknown) === 'card', () => closed++);
	const click = (target: unknown) => page.dispatchEvent(Object.defineProperty(new Event('pointerdown'), 'target', { value: target }));
	const press = (key: string) => {
		const e = Object.assign(new Event('keydown'), { key });
		page.dispatchEvent(e);
		return e;
	};
	click('card');
	assert.equal(closed, 0, 'a click on it does nothing');
	assert.equal(press('a').cancelBubble, false, 'other keys go on to the game');
	assert.equal(closed, 0);
	click('snow');
	assert.equal(closed, 1);
	assert.equal(press('Escape').cancelBubble, true);
	assert.equal(closed, 2);
	stop();
	click('snow');
	press('Escape');
	assert.equal(closed, 2, 'once closed it listens no more');
});

test('the About card, the settings and the player menu all close that way', () => {
	for (const file of ['App', 'components/GameStage', 'components/Wallet']) assert.match(readFileSync(new URL(`../src/${file}.tsx`, import.meta.url), 'utf8'), /return whenLeft\(/, file);
});
