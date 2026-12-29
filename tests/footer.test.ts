import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BlizzardGlide } from '../src/games/glide.js';
import { IcebergHop } from '../src/games/hop.js';
import { AvalancheRun } from '../src/games/runner.js';
import { SlipperySlope } from '../src/games/slide.js';
import { SCENES } from '../src/games/slide-scenes.js';
import { SnowballStack } from '../src/games/stack.js';
import type { Game, GameState } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';

const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const sfx = new Proxy({}, { get: () => () => undefined });
/** The view in logical pixels, and how far up its bottom edge the footer's words reach. */
const COMPUTER = [1130, 635, 37] as const;
const PHONE = [423, 916, 39] as const;
/** the lowest window: a phone with a home bar, sideways in its browser */
const SIDEWAYS = [1375, 635, 69] as const;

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
	const links = [...foot.matchAll(/<a href="([^"]+)" target="_blank" rel="noreferrer">\s*([^<]*?)\s*<\/a>/g)].map((m) => [m[2], m[1]]);
	assert.deepEqual(links, [['CLAY Hackathon III', 'https://hackathon.lofitheyeti.com'], ['© Lofi', 'https://lofitheyeti.com']]);
	const [wide, phone] = [/\n\.site-foot \{[^}]*\bgap: (\d+)px/, /@media \(max-width: 599px\) \{\s*\.site-foot \{[^}]*\bgap: (\d+)px/].map((rule) => Number(rule.exec(css)?.[1]));
	assert.ok(phone < wide && wide < 26, `${phone} px apart on a phone, ${wide} px on a computer`);
});

/** What a length in the stylesheet comes to on a phone that keeps this much free for its home bar. */
const px = (length: string, bar: number) =>
	Function('max', 'clamp', `return ${length.replace(/env\([^)]*\)/g, String(bar)).replace(/(\d)px/g, '$1')}`)(Math.max, (low: number, v: number, high: number) => Math.max(low, Math.min(v, high))) as number;

test('on a phone the footer is down at the edge of the screen, and still clear of the home bar', () => {
	const css = file('src/styles.css');
	const [upright, shortest] = [/@media \(max-width: 599px\), \(max-height: 480px\) \{\s*\.site-foot \{([^}]*)\}/, /@media \(max-height: 350px\) and \(min-width: 540px\) \{\s*\.site-foot \{([^}]*)\}/].map((rule) => rule.exec(css)?.[1] ?? '');
	for (const [name, rule, tall] of [['upright', upright, 32], ['the shortest sideways', shortest, 20]] as const) {
		const bottom = /\bbottom: ([^;]+);/.exec(rule)?.[1] ?? '';
		assert.ok(bottom, name);
		// its words fill the middle 20 pixels of its row
		const [free, over] = [0, 34].map((bar) => px(bottom, bar) + tall / 2 - 10);
		assert.ok(free >= 4 && free <= 10, `${name}: ${free} px over the edge`);
		// the home bar of an iPhone is 8 to 13 px over the edge
		assert.ok(over >= 15 && over <= 18, `${name}: ${over} px over the edge of a phone with a home bar`);
	}
});

test('the footer is dark on snow and light at night, in every game and theme', () => {
	const snowy = (Kind: new (host: never) => Game, set?: object) => [COMPUTER, PHONE, SIDEWAYS].map((view) => open(Kind, view, set).snowy);
	assert.deepEqual(snowy(AvalancheRun), [true, true, true]);
	assert.deepEqual(snowy(SnowballStack), [true, true, true]);
	assert.deepEqual(snowy(SnowballStack, { cam: -900 }), [false, false, false], 'paused high up, the ground is out of sight');
	assert.deepEqual(snowy(BlizzardGlide), [false, false, false]);
	assert.deepEqual(snowy(IcebergHop), [false, false, false]);
	// only the last night is too dark for dark words
	SCENES.forEach(({ name }, i) => assert.deepEqual(snowy(SlipperySlope, { level: i * 10 }), Array(3).fill(name !== 'Aurora night'), name));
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
	for (const [state, sideways, elsewhere] of [['play', 3, 3], ['paused', 0, 3], ['idle', 0, 3], ['over', 0, 3]] as const) {
		assert.equal(buttons(SIDEWAYS, state), sideways, `sideways, ${state}`);
		assert.equal(buttons(COMPUTER, state), elsewhere, `computer, ${state}`);
		assert.equal(buttons(PHONE, state), elsewhere, `phone, ${state}`);
	}
});

test('Slippery Slope: the snow lies under the whole footer, in every scene', () => {
	for (const view of [COMPUTER, PHONE, SIDEWAYS])
		SCENES.forEach(({ name }, i) => {
			const [width, height, foot] = view;
			const game = open(SlipperySlope, view, { level: i * 10 });
			game.draw(new Paper().getContext() as never, 0, 0);
			// the snow in front is the last one that goes on past both sides of the window
			const snow = (game as unknown as { bg: Paper }).bg.traced.filter((line) => line.length > 20 && line.some(([x]) => x > width) && line.some(([x]) => x <= 0)).at(-1)!;
			const top = Math.max(...snow.filter(([x, y]) => x >= 0 && x <= width && y < height).map(([, y]) => y));
			assert.ok(top <= height - foot, `${name}: the snow starts ${Math.round(height - top)} px up, the words reach ${foot} px`);
		});
});
