import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { Game, GameState } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';

standInBrowser();
/** On a phone the logo and the buttons at the top are where the score is during a run. */
let phone = false;
Object.assign(globalThis, { window: { matchMedia: (query: string) => ({ get matches() { return phone && query.includes('max-width'); } }) } });
const { COLORS } = await import('../src/games/draw.js');
const { AvalancheRun } = await import('../src/games/runner.js');
const { SlipperySlope } = await import('../src/games/slide.js');
const { SnowballStack } = await import('../src/games/stack.js');
const { BlizzardGlide } = await import('../src/games/glide.js');
const { IcebergHop } = await import('../src/games/hop.js');
const { LINES } = await import('../src/games/lofi-lines.js');

const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const sfx = new Proxy({}, { get: () => () => undefined });
const STATES: GameState[] = ['idle', 'play', 'paused', 'ending', 'over'];
const GAMES = [AvalancheRun, SlipperySlope, SnowballStack, BlizzardGlide, IcebergHop];

function drawn(Kind: new (host: never) => Game, state: GameState) {
	const paper = new Paper();
	const game = new Kind({ sfx, onOver() {} } as never);
	if (phone) game.resize(423, 916, 39);
	else game.resize(1130, 635, 37);
	game.state = state;
	game.draw(paper.getContext() as never, 0, 0);
	return paper;
}

test('the score is always at the top of a computer screen, and on a phone only in a run', () => {
	for (const [where, small] of [['computer', false], ['phone', true]] as const) {
		phone = small;
		for (const Kind of GAMES) for (const state of STATES) {
			// the board of Slippery Slope has its numbers on it, below the buttons
			const shows = !small || Kind === SlipperySlope || !['idle', 'over'].includes(state);
			assert.equal(drawn(Kind, state).colors.includes(COLORS.score), shows, `${Kind.name} on a ${where}, ${state}`);
		}
	}
	phone = false;
});

test('Iceberg Hop: behind the end screen he is still in the water he fell into', () => {
	const game: Game = new IcebergHop({ sfx, onOver() {} } as never);
	game.resize(1130, 635);
	game.start();
	// a tap is far too short a jump
	for (let i = 0; i < 60 * 30 && game.state !== 'over'; i++) {
		if (!(i % 60)) game.pointerDown(0, 0);
		if (i % 60 === 1) game.pointerUp(0, 0);
		game.update(1 / 60);
	}
	assert.equal(game.state, 'over');
	const paper = new Paper();
	game.draw(paper.getContext() as never, 0, 0);
	assert.ok(paper.stamps.some(([from]) => from === LINES.up.ink), 'both hands up over the water');
	assert.ok(!paper.stamps.some(([from]) => from === LINES.stand.ink), 'not standing on it');
});

test('on the lowest sideways phones a long score gets smaller, so it stays in its half', () => {
	assert.match(file('src/components/GameStage.tsx'), /'--length': points\(result\.score\)\.length/);
	const [, times, less] = /\(max-height: 330px\)[^@]*\.score-big \{ font-size: min\(clamp\(48px, 20vh, 64px\), \((\d+)vw - (\d+)px\) \/ var\(--length\)\); \}/.exec(file('src/styles.css')) ?? [];
	const size = (wide: number, score: string) => Math.min(64, ((Number(times) / 100) * wide - Number(less)) / score.length);
	// measured in a browser: how wide 888,888 is at a size of 1, and how much of the window is not for the score
	for (const wide of [540, 568, 600, 667]) assert.ok(size(wide, '888,888') * 4.34 <= wide - 382, `${wide}: ${size(wide, '888,888')}`);
	assert.equal(size(568, '849'), 64, 'a short score stays as big as ever');
});

test('no picture stands in line before the page: everything in the games is drawn in code', () => {
	const pages = ['index.html', 'public/privacy.html', 'src/App.tsx', ...readdirSync(new URL('../src/components/', import.meta.url)).map((name) => `src/components/${name}`)].map(file);
	assert.deepEqual([...pages[0].matchAll(/<link rel="preload" as="image" href="([^"]+)"/g)].map(([, href]) => href), []);
	for (const [, name] of pages.join('\n').matchAll(/art\/([\w-]+\.\w+)/g)) assert.ok(existsSync(new URL(`../public/art/${name}`, import.meta.url)), `${name} is missing`);
});
