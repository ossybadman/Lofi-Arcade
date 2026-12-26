import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COLORS } from '../src/games/draw.js';
import { GAME_IDS } from '../src/games/types.js';

const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the menu shows the games in the chosen order', () => {
	assert.deepEqual(GAME_IDS, ['runner', 'slide', 'stack', 'glide', 'hop']);
});

test('the score has its own color, the same in the games and on the end screen', () => {
	const css = file('src/styles.css');
	assert.match(COLORS.score, /^#[0-9a-f]{6}$/);
	assert.ok(![COLORS.snow, COLORS.ice, COLORS.gold, COLORS.ember, '#ffffff'].includes(COLORS.score));
	assert.equal(/--score: (#[0-9a-f]{6});/.exec(css)?.[1], COLORS.score);
	assert.match(css, /\.score-big \{[^}]*color: var\(--score\)/);
	for (const game of GAME_IDS) assert.match(file(`src/games/${game}.ts`), /label\(c, String\(this\.(score(\(\))?|metres\(\))\),[^;]*COLORS\.score/, game);
});

/**
 * An iPhone draws a letter as the icon while it asks for the logo. It has nothing to ask for when the page
 * already loaded the logo from the same address and may keep it.
 */
test('adding the game to a home screen finds the logo already on the phone', () => {
	const icon = /<link rel="apple-touch-icon" href="([^"]+)"/.exec(file('index.html'))?.[1];
	assert.match(icon ?? '', /^\/apple-touch-icon\.png\?v=\d+$/);
	for (const page of ['src/App.tsx', 'public/privacy.html']) assert.ok(file(page).includes(`<img src="${icon}"`), `${page} shows the same address`);
	const rules = JSON.parse(file('vercel.json')).headers as { source: string; has?: { type: string; key: string }[]; headers: { key: string; value: string }[] }[];
	const rule = rules.find((r) => r.source === '/apple-touch-icon.png');
	assert.deepEqual(rule?.has, [{ type: 'query', key: 'v' }]);
	assert.match(rule?.headers.find((h) => h.key === 'Cache-Control')?.value ?? '', /max-age=[1-9]\d{4,}/);
});
