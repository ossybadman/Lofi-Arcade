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

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('on the leaderboard gold, silver and bronze each fill their row, and color its place and score', () => {
	const css = read('styles.css');
	const medals = [1, 2, 3].map((place) => css.match(new RegExp(`\\.lb-rows li:nth-child\\(${place}\\) \\{ --medal: (\\d+) (\\d+) (\\d+); \\}`))?.slice(1).map(Number));
	const [gold, silver, bronze] = medals as number[][];
	assert.ok(gold[0] > gold[2] + 100 && gold[1] > 190, 'gold');
	assert.ok(Math.max(...silver) - Math.min(...silver) < 30 && silver[0] > 200, 'silver');
	assert.ok(bronze[0] > bronze[2] + 100 && bronze[1] < 160, 'bronze');
	assert.match(css, /\.lb-rows li:nth-child\(-n \+ 3\) \{ background: rgb\(var\(--medal\) \/ 0\.\d+\); \}/);
	assert.match(css, /\.lb-rows li:nth-child\(-n \+ 3\) :is\(\.rank, \.pts\) \{ color: rgb\(var\(--medal\)\); \}/);
});

test('on the leaderboard a player finds the own row by its color, also with a medal, and nobody else has that color', () => {
	const board = read('components/Leaderboard.tsx');
	assert.match(board, /const me = useDemoAddress\(\) \?\? useCurrentAccount\(\)\?\.address;/);
	assert.match(board, /<li key=\{r\.player\} className=\{r\.player === me \? 'mine' : undefined\}>/);
	assert.doesNotMatch(board, />\s*[Yy]ou\b/, 'the color says it, no word is needed');
	const css = read('styles.css');
	assert.match(css, /\.lb-rows \.mine \.who \{ color: var\(--score\); \}/);
	// the row of someone with a medal keeps its fill
	assert.ok(css.indexOf('.lb-rows .mine {') < css.indexOf('.lb-rows li:nth-child(-n + 3) {'));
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
