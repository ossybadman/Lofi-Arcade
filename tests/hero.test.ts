import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { CRACK, HERO_ART, RIM, SHARDS, heroOn } from '../src/components/hero-ice.js';
import { BlizzardGlide } from '../src/games/glide.js';
import { IcebergHop } from '../src/games/hop.js';
import { COLORS } from '../src/games/draw.js';
import { AvalancheRun } from '../src/games/runner.js';
import { LINES } from '../src/games/lofi-lines.js';
import { shapes } from '../src/games/lofi.js';
import { SlipperySlope } from '../src/games/slide.js';
import { SnowballStack } from '../src/games/stack.js';
import type { Game, GameState } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';

const root = new URL('../', import.meta.url);
const sfx = new Proxy({}, { get: () => () => undefined });
/** The blue of his face, hands and feet, which nothing else in the games has. */
const SKIN = /^#6298cb$/;

test('the menu and the end screen leave the scene bare: the big Lofi stands there, and the card has the score', () => {
	standInBrowser();
	for (const Kind of [AvalancheRun, SlipperySlope, SnowballStack, BlizzardGlide, IcebergHop]) {
		const colors = (state: GameState) => {
			const paper = new Paper();
			const game: Game = new Kind({ sfx, onOver() {} } as never);
			game.resize(1130, 635, 37);
			game.state = state;
			game.draw(paper.getContext() as never, 0, 0);
			return paper.colors.filter((color) => typeof color === 'string');
		};
		for (const [state, shown] of [['idle', false], ['over', false], ['play', true], ['paused', true], ['ending', true]] as const) {
			const seen = colors(state);
			assert.equal(seen.some((color) => SKIN.test(color)), shown, `the small Lofi in ${Kind.name}, ${state}`);
			assert.equal(seen.includes(COLORS.score), shown, `the score in ${Kind.name}, ${state}`);
		}
	}
});

test('the big Lofi never comes late: his picture is small and fetched with the page', () => {
	const page = readFileSync(new URL('index.html', root), 'utf8');
	assert.match(page, new RegExp(`<link rel="preload" as="image" href="${HERO_ART}"[^>]*fetchpriority="high"`));
	assert.ok(statSync(new URL(`public${HERO_ART}`, root)).size < 120_000);
	// everything else is drawn in code, so nothing stands in line before him
	const early = [...page.matchAll(/<link rel="preload" as="image" href="([^"]+)"/g)].map((found) => found[1]);
	assert.deepEqual(early, [HERO_ART]);
});

test('a new best ends with him free and lifting the Sui coin, any other run with him in the ice', () => {
	assert.deepEqual(heroOn('menu', false), { coin: false, ice: 'none' });
	assert.deepEqual(heroOn('over', false), { coin: false, ice: 'whole' });
	assert.deepEqual(heroOn('leaving', false), { coin: false, ice: 'breaking' });
	assert.deepEqual(heroOn('over', true), { coin: true, ice: 'none' });
	// back on the menu he holds his flag again
	assert.deepEqual(heroOn('menu', true), { coin: false, ice: 'none' });
});

test('the coin he lifts and the arms that hold it are the official drawing, whole, ink first', () => {
	for (const name of Object.keys(LINES) as (keyof typeof LINES)[]) {
		const drawn = shapes(name);
		assert.deepEqual(drawn.map((shape) => shape.d), Object.values(LINES[name]));
		assert.equal(drawn[0].fill, '#0c101a');
		assert.ok(drawn.every((shape) => /^#[0-9a-f]{6}$/.test(shape.fill)), name);
	}
	// only the Sui drop has a place of its own on the coin
	assert.deepEqual(shapes('coin').filter((shape) => shape.transform).map((shape) => shape.fill), ['#ffffff']);
	assert.ok(shapes('up').every((shape) => !shape.transform));
});

test('the ice round him is already cracked, and flies apart to every side when he is set free', () => {
	assert.ok(RIM.some((corner) => String(corner) === String(CRACK[0][0])), 'the crack starts at the rim');
	assert.ok(SHARDS.length >= 12, `${SHARDS.length} pieces`);
	for (const [side, flies] of Object.entries({ left: SHARDS.some((s) => s.x < -60), right: SHARDS.some((s) => s.x > 60), up: SHARDS.some((s) => s.y < -60), down: SHARDS.some((s) => s.y > 60) })) assert.ok(flies, side);
});
