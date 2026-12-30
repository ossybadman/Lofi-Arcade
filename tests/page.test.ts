import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BADGE_SCORES } from '../scripts/badge-scores.js';
import { BADGE_DESCRIPTION } from '../scripts/badge-text.js';
import { COLORS } from '../src/games/draw.js';
import { SNOW } from '../src/games/snow.js';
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

test('everything in the top bar is as high as the logo, on every screen', () => {
	const css = file('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
	assert.match(css, /\n\.topbar \{\s*--bar: \d+px;/);
	const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, names, inside]) => [names.trim().split(/,\s*/), inside] as const);
	for (const part of ['.brand img', '.ghost-btn', '.wallet-btn', '.avatar-btn']) {
		const heights = rules.filter(([names]) => names.includes(part)).flatMap(([, inside]) => [...inside.matchAll(/(?<![\w-])(?:min-|max-)?height: ([^;]+);/g)].map((m) => m[1]));
		assert.deepEqual(heights, ['var(--bar)'], part);
	}
});

test('the circle at the top shows Lofi, and no badge', () => {
	// on a dark sky the circle has the same thin line round it as About
	const line = 'inset 0 0 0 1px var(--line)';
	const rule = (name: string) => file('src/styles.css').split(`\n${name} {`)[1]?.split('}')[0] ?? '';
	for (const name of ['.ghost-btn', '.avatar-btn::after']) assert.ok(rule(name).includes(line), name);
	const circle = /className="avatar-btn"[^]*?<\/button>/.exec(file('src/components/Wallet.tsx'))?.[0] ?? '';
	assert.match(circle, />\s*<LofiFace \/>\s*<\/button>/);
});

/** An iPhone counts the padding of a box that has only a ratio into the 100% height of what is in it. */
test('the badges and the clothes keep their shape in their frames, on an iPhone too', () => {
	const css = file('src/styles.css');
	for (const name of ['.badge-art', '.item canvas']) {
		const rule = css.split(`\n${name} {`)[1]?.split('}')[0] ?? '';
		assert.match(rule, / width: 100%;/, name);
		assert.doesNotMatch(rule, /height:/, name);
	}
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
	assert.equal(tag('og:title'), 'Play Lofi: Snow Arcade');
	assert.equal(tag('og:url'), 'https://playlofi.xyz/');
	assert.ok(tag('og:image').startsWith(tag('og:url')));
	assert.equal(tag('twitter:card'), 'summary');
	assert.equal(tag('twitter:title'), 'Play Lofi: Snow Arcade');
	assert.equal(tag('twitter:url'), 'https://playlofi.xyz/');
	assert.equal(/<title>([^<]+)<\/title>/.exec(html)?.[1], 'Play Lofi: Snow Arcade');
	assert.equal(/<link rel="canonical" href="([^"]+)"/.exec(html)?.[1], 'https://playlofi.xyz/');
	for (const name of ['description', 'og:description']) assert.match(tag(name), /five/i, name);
	assert.doesNotMatch(html, /Lofi Snow Arcade/);
});

test('the home screen and the top bar use the Play Lofi name', () => {
	const manifest = JSON.parse(file('public/manifest.webmanifest')) as { name: string; short_name: string };
	assert.equal(manifest.name, 'Play Lofi: Snow Arcade');
	assert.equal(manifest.short_name, 'Play Lofi');
	assert.match(file('index.html'), /rel="manifest" href="\/manifest\.webmanifest"/);
	assert.match(file('src/App.tsx'), /Play <em>Lofi<\/em>/);
	assert.match(file('public/privacy.html'), /Play <b>Lofi<\/b>/);
	assert.match(file('public/privacy.html'), /<title>Privacy \| Play Lofi: Snow Arcade<\/title>/);
	assert.doesNotMatch(file('src/App.tsx') + file('public/privacy.html') + file('README.md'), /Lofi Snow Arcade/);
});

test('Google sign-in returns to the page origin and path', () => {
	assert.match(file('src/dapp-kit.ts'), /redirectUrl: `\$\{window\.location\.origin\}\$\{window\.location\.pathname\}`/);
});

test('search engines find the public site and the Privacy page', () => {
	assert.equal(/<link rel="canonical" href="([^"]+)"/.exec(file('public/privacy.html'))?.[1], 'https://playlofi.xyz/privacy.html');
	assert.match(file('public/robots.txt'), /Sitemap: https:\/\/playlofi\.xyz\/sitemap\.xml/);
	assert.match(file('public/sitemap.xml'), /https:\/\/playlofi\.xyz\//);
	assert.match(file('public/sitemap.xml'), /https:\/\/playlofi\.xyz\/privacy\.html/);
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

/** An iPhone pulls a page past its ends and shows what lies behind it. */
test('on phones, neither the flag of Lofi nor the moon touches a word of the Privacy page', () => {
	const page = file('public/privacy.html');
	// in two columns, the text over him goes down to the end of its part of the page
	const [, least, more, share, most] = /@media \(max-width: 960px\) \{\s*main\.wrap \{ padding-block: 84px clamp\((\d+)px, (\d+)px \+ ([\d.]+)vh, (\d+)px\); \}/.exec(page)!.map(Number);
	const between = (low: number, at: number, high: number) => Math.min(high, Math.max(low, at));
	for (let high = 320; high <= 1400; high += 20) {
		// how far he stands out over the snow's part of the page (see drawScene)
		const over = 10 + (9.5 * between(116, high * 0.19, 220)) / 27;
		const room = between(least, more + (high * share) / 100, most);
		assert.ok(room >= over + 10, `${high} high: ${Math.round(room)} of room for ${Math.round(over)}`);
	}
	// the title ends 243 from the left
	const moonAt = new Function('vw', `return ${/const m = \{ x: ([^\n]+), y: /.exec(page)?.[1]}`);
	for (let wide = 320; wide <= 600; wide += 5) assert.ok(moonAt(wide) - 30 >= 250 && moonAt(wide) + 30 <= wide, `${wide} wide`);
});

test('the Privacy page ends with its snow: pulled further, there is only more sky above and more snow below', () => {
	const page = file('public/privacy.html');
	const ends = ['#071330', SNOW];
	assert.match(page, /\n\s*html \{ overscroll-behavior-y: none; \}/);
	// its drawing is as big as whole pixels, as those of the games: no thin line of another color at its end
	for (const [side, size] of [['vw', 'clientWidth'], ['vh', 'offsetHeight']]) assert.ok(page.includes(`${side} = Math.round(document.body.${size} * d) / d;`), side);
	assert.match(file('src/components/GameStage.tsx'), /const \[cw, ch\] = wholePixels\(canvas, dpr\);/);
	// over the game: behind it is the window it opens in, blue as its sky until the page is there
	const css = file('src/styles.css');
	assert.match(css, /\n\.privacy \{[^}]*linear-gradient\(#071330, #22508e\)/);
	assert.deepEqual(/\n\.privacy\.ready \{ background: linear-gradient\((#\w+) 50%, (#\w+) 50%\); \}/.exec(css)?.slice(1), ends);
	const link = file('src/components/Privacy.tsx');
	assert.match(link, /className=\{ready \? 'privacy ready' : 'privacy'\}/);
	assert.match(link, /<iframe [^>]*onLoad=\{\(\) => setReady\(true\)\}/);
	// as a page of its own: behind it is one color, the one of the end that is nearer
	const behind = new Function(`return ${/const behind = ([^\n]+);\r?\n/.exec(page)?.[1]}`)();
	assert.deepEqual([behind(-40, 281), behind(0, 281), behind(281, 281), behind(420, 281)], [ends[0], ends[0], ends[1], ends[1]]);
});

test('the project and the text of the badges on Sui carry the new name', () => {
	for (const f of ['package.json', 'package-lock.json']) assert.equal((JSON.parse(file(f)) as { name: string }).name, 'play-lofi', f);
	assert.equal(BADGE_DESCRIPTION, 'Earned with a score of {score} in Play Lofi: Snow Arcade.');
	// new badges get it when the contract is published, and set-site.ts gives it to those already on chain
	for (const f of ['scripts/publish.ts', 'scripts/set-site.ts']) assert.match(file(f), /'description'[^\n]*BADGE_DESCRIPTION/, f);
});

test('the README shows the badge scores that go to Sui, and every badge and thing to wear', () => {
	const readme = file('README.md');
	const names = { runner: 'Avalanche Run', slide: 'Slippery Slope', stack: 'Snowball Stack', glide: 'Blizzard Glide', hop: 'Iceberg Hop' };
	for (const id of GAME_IDS) {
		const row = readme.split(/\r?\n/).find((line) => line.startsWith(`| ${names[id]} | **`)) ?? '';
		assert.deepEqual([...row.matchAll(/\*\*([\d,]+)\*\*/g)].map((m) => Number(m[1].replace(',', ''))), BADGE_SCORES[id], id);
	}
	const pictures = [...readme.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
	assert.equal(new Set(pictures.filter((p) => p.startsWith('docs/nfts/'))).size, 45);
	for (const p of pictures) assert.ok(existsSync(new URL(`../${p}`, import.meta.url)), p);
});
