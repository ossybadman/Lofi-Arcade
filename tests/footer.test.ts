import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BlizzardGlide } from '../src/games/glide.js';
import { IcebergHop } from '../src/games/hop.js';
import { AvalancheRun } from '../src/games/runner.js';
import { SlipperySlope } from '../src/games/slide.js';
import { SnowballStack } from '../src/games/stack.js';
import type { Game, GameState } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';

const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const sfx = new Proxy({}, { get: () => () => undefined });
/** The view in logical pixels, and how far up its bottom edge the footer's words reach. */
const COMPUTER = [1130, 635, 37] as const;
const PHONE = [423, 916, 46] as const;
const SIDEWAYS = [1375, 635, 68] as const;

function open(Kind: new (host: never) => Game, view: readonly [number, number, number], set: object = {}) {
	standInBrowser();
	const game = new Kind({ sfx, onOver() {} } as never);
	game.resize(...view);
	return Object.assign(game, set);
}

test('the footer is three names on one line, closer together on a phone', () => {
	const foot = /<footer className="site-foot[^]*?<\/footer>/.exec(file('src/App.tsx'))?.[0] ?? '';
	const words = foot.replace('<PrivacyLink />', 'Privacy').replace(/<[^>]*>/g, '\n').split('\n').map((word) => word.trim()).filter(Boolean);
	assert.deepEqual(words, ['CLAY Hackathon III', '© Lofi', 'Privacy']);
	const css = file('src/styles.css');
	assert.match(css, /\n\.site-foot \{[^}]*white-space: nowrap/);
	const [wide, phone] = [/\n\.site-foot \{[^}]*\bgap: (\d+)px/, /@media \(max-width: 599px\) \{\s*\.site-foot \{[^}]*\bgap: (\d+)px/].map((rule) => Number(rule.exec(css)?.[1]));
	assert.ok(phone < wide, `${phone} px apart on a phone, ${wide} px on a computer`);
});

test('the footer is dark on snow and light at night, in every game and theme', () => {
	const snowy = (Kind: new (host: never) => Game, set?: object) => [COMPUTER, PHONE, SIDEWAYS].map((view) => open(Kind, view, set).snowy);
	assert.deepEqual(snowy(AvalancheRun), [true, true, true]);
	assert.deepEqual(snowy(SnowballStack), [true, true, true]);
	assert.deepEqual(snowy(SnowballStack, { cam: -900 }), [false, false, false], 'paused high up, the ground is out of sight');
	assert.deepEqual(snowy(BlizzardGlide), [false, false, false]);
	assert.deepEqual(snowy(IcebergHop), [false, false, false]);
	const themes = { 'winter day': true, 'cozy dusk': true, 'glacier glass': false, 'moonlit pond': true, 'aurora night': false };
	Object.entries(themes).forEach(([theme, snow], i) => assert.deepEqual(snowy(SlipperySlope, { level: i * 10 }), [snow, snow, snow], theme));
});

test('Avalanche Run: no tree or rock stands behind the footer, and none is ever hidden during a run', () => {
	for (const view of [COMPUTER, PHONE, SIDEWAYS]) {
		const [, height, foot] = view;
		const low = { type: 'tree', x: 0, y: height - foot / 2, s: 1, vx: 0, rot: 0 };
		const high = { ...low, type: 'rock', y: height - foot - 60 };
		const shown = (state: GameState) => {
			const seen: object[] = [];
			const game = open(AvalancheRun, view, { state, objs: [low, high], drawObj: (_: unknown, obj: object) => seen.push(obj) });
			game.draw(new Paper().getContext() as never, 0, 0);
			return seen;
		};
		for (const state of ['idle', 'over'] as const) assert.deepEqual(shown(state), [high], state);
		for (const state of ['play', 'paused', 'ending'] as const) assert.equal(shown(state).length, 2, state);
	}
});

test('Slippery Slope: the buttons of the board never show through the footer', () => {
	const buttons = (view: readonly [number, number, number], state: GameState) => {
		const screen = new Paper();
		open(SlipperySlope, view, { state }).draw(screen.getContext() as never, 0, 0);
		return screen.words.filter((word) => /^(Restart|Undo|Hint)/.test(word)).length;
	};
	assert.equal(buttons(SIDEWAYS, 'play'), 3);
	for (const state of ['idle', 'paused', 'over'] as const) {
		assert.equal(buttons(SIDEWAYS, state), 0, `sideways, ${state}`);
		assert.equal(buttons(COMPUTER, state), 3, `computer, ${state}`);
		assert.equal(buttons(PHONE, state), 3, `phone, ${state}`);
	}
});

test('Slippery Slope: the snow of Cozy Dusk lies under the whole footer', () => {
	for (const view of [COMPUTER, PHONE, SIDEWAYS]) {
		const [, height, foot] = view;
		const game = open(SlipperySlope, view, { level: 10 });
		game.draw(new Paper().getContext() as never, 0, 0);
		const top = (game as unknown as { bg: Paper }).bg.boxes.find(([color]) => color === '#f3e9f0')?.[1] ?? Infinity;
		assert.ok(top <= height - foot, `the snow starts ${height - top} px up, the words reach ${foot} px`);
	}
});
