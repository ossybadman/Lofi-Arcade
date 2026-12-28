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
	for (const game of GAME_IDS) assert.match(file(`src/games/${game}.ts`), /label\(c, points\(this\.(score(\(\))?|meters\(\))\),[^;]*COLORS\.score/, game);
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

/** A browser keeps a tab icon for weeks, so a new one needs a new address, the same on both pages. */
test('the browser tab shows the new logo, on the game and on the Privacy page', () => {
	const icon = (page: string) => /<link rel="icon" type="image\/png" href="([^"]+)"/.exec(file(page))?.[1] ?? '';
	assert.match(icon('index.html'), /^\/favicon\.png\?v=\d+$/);
	assert.equal(icon('public/privacy.html'), icon('index.html'));
});

test('a shared link has a picture, its own address, and a line about all five games', () => {
	const html = file('index.html');
	const tag = (name: string) => new RegExp(`<meta (?:property|name)="${name}" content="([^"]+)"`).exec(html)?.[1] ?? '';
	assert.equal(tag('og:type'), 'website');
	assert.equal(tag('og:url'), 'https://lofi-snow-arcade.vercel.app/');
	assert.ok(tag('og:image').startsWith(tag('og:url')));
	assert.equal(tag('twitter:card'), 'summary');
	for (const name of ['description', 'og:description']) assert.match(tag(name), /five/i, name);
});

/** The picture is big. Loaded only when the card opens, it would come after the card. */
test('the picture in the About card is loaded ahead', () => {
	const app = file('src/App.tsx');
	const picture = /<img src=\{(\w+)\} alt="Lofi the Yeti/.exec(app)?.[1];
	assert.ok(picture, 'the card shows it');
	assert.match(app, new RegExp(`\\.src = ${picture};`));
});

test('every class in the styles is on the page', () => {
	const files = ['App', ...['Badges', 'Closet', 'GameStage', 'HowToPlay', 'Leaderboard', 'PlayerName', 'Privacy', 'Wallet'].map((name) => `components/${name}`)];
	const page = files.flatMap((name) => [...file(`src/${name}.tsx`).matchAll(/className=(?:"([^"]*)"|\{(.*?)\}(?=[\s>/]))/g)].map((m) => m[1] ?? m[2])).join(' ');
	const styles = file('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
	const unused = new Set([...styles.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]).filter((name) => !new RegExp(`(?<![\\w-])${name.replace(/^tier-\d$/, 'tier-')}(?![\\w])`).test(page)));
	assert.deepEqual([...unused], []);
});

/** Under the ice he stands on, the picture has a strip of sea that ends in a straight line on three sides. */
test('Lofi with the flag stands in the snow, without the sea of his picture', () => {
	const trims = { 'the About card': /\.about-scene img \{[^}]*clip-path: polygon\(([^)]+)\)/.exec(file('src/styles.css')), 'the Privacy page': /\.lofi \{[^}]*clip-path: polygon\(([^)]+)\)/.exec(file('public/privacy.html')) };
	for (const [where, trim] of Object.entries(trims)) {
		const corners = trim?.[1].split(',').map((corner) => corner.trim().split(' ').map(parseFloat)) ?? [];
		const low = corners.filter(([, y]) => y > 94.7);
		assert.ok(low.length > 3, `${where} trims the picture`);
		// the ice reaches from 1 to 67 percent of the picture, and his foot to 83
		for (const [x, y] of low) assert.ok(x > 1 && x < 83.5, `${where} shows the sea at ${x}% ${y}%`);
	}
	assert.equal(trims['the About card']?.[1], trims['the Privacy page']?.[1]);
});
