import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { drawAboutScene } from '../src/games/about-scene.js';
import { Aurora } from '../src/games/aurora.js';
import { BlizzardGlide } from '../src/games/glide.js';
import { IcebergHop } from '../src/games/hop.js';
import { Portrait } from '../src/games/portrait.js';
import { SCENES } from '../src/games/slide-scenes.js';
import { SnowballStack } from '../src/games/stack.js';
import { Paper, standInBrowser } from './paper.js';

standInBrowser();
type C = CanvasRenderingContext2D;
const drawn = (paint: (c: C) => void) => {
	const paper = new Paper();
	paint(paper.getContext() as C);
	return paper;
};
interface Open {
	resize(w: number, h: number, foot: number): void;
	start(): void;
	update(dt: number): void;
	draw(c: C, t: number, dt: number): void;
	wallAt(x: number): { top: number; bot: number };
	oy: number;
	dist: number;
}
const VIEWS = [[1130, 635, 37], [423, 916, 46], [1480, 635, 37]] as const;
const game = (Kind: new (host: never) => object, view: readonly [number, number, number] = VIEWS[0]) => {
	const one = new Kind({ sfx: new Proxy({}, { get: () => () => undefined }), onOver() {} } as never) as Open;
	one.resize(...view);
	one.start();
	one.update(1 / 60);
	return one;
};
/** The first color of a scene's picture in Slippery Slope, and all that moves in front of it. */
const scene = (name: string) => (c: C) => {
	const one = SCENES.find((s) => s.name === name)!;
	one.bg(c, 1130, 635, 30);
	one.live?.(c, 1130, 635, 0);
};
const NIGHTS: Record<string, (c: C) => void> = {
	'Iceberg Hop': (c) => game(IcebergHop).draw(c, 0, 0),
	'Snowball Stack': (c) => game(SnowballStack).draw(c, 0, 0),
	'Blizzard Glide': (c) => game(BlizzardGlide).draw(c, 0, 0),
	'Slippery Slope': scene('Moonlit pond'),
	'the About card': (c) => drawAboutScene(c, 400, 150, 0),
	'the picture in the menu': (c) => new Portrait().draw(c, 208, 410, 0, 9),
};
/** The face of the moon, and how big it is in the games. */
const MOON = '#d3deee';
const BIG = 30;

test('every night has the same sky, with the same moon and the same stars', () => {
	for (const [where, paint] of Object.entries(NIGHTS)) {
		const { stops, colors, dots } = drawn(paint);
		assert.equal(stops[0], '#071330', `${where}: dark blue high up`);
		assert.ok(stops.includes('#22508e'), `${where}: lighter down at the horizon`);
		assert.ok(colors.includes(MOON), `${where}: the moon`);
		// a star is a dot of half to one and a half
		assert.ok(dots.filter(([, , r]) => r >= 0.5 && r <= 1.5).length >= 8, `${where}: the stars`);
	}
});

test('the evening before it already has that moon', () => {
	assert.ok(drawn(scene('Blue hour')).colors.includes(MOON));
});

test('in the ice cave the moon stands in the open as the run starts, on every screen', () => {
	for (const view of VIEWS) {
		const cave = game(BlizzardGlide, view);
		const [x, y] = drawn((c) => cave.draw(c, 0, 0)).dots.find(([, , r]) => r === BIG) ?? [NaN, NaN];
		assert.ok(Math.abs(x / view[0] - 0.78) < 0.01, `${view}: at ${x}, as in the other games`);
		const { top, bot } = cave.wallAt(cave.dist + x);
		assert.ok(y - BIG > cave.oy + top && y + BIG < cave.oy + bot, `${view}: ${y} between ${cave.oy + top} and ${cave.oy + bot}`);
	}
});

test('Slippery Slope and Snowball Stack have the same northern lights', () => {
	const seen: number[] = [];
	const draw = Aurora.prototype.draw;
	Aurora.prototype.draw = (_c, vw) => void seen.push(vw);
	try {
		drawn(scene('Aurora night'));
		assert.deepEqual(seen, [1130]);
		drawn(NIGHTS['Snowball Stack']);
		assert.deepEqual(seen, [1130, 1130]);
	} finally {
		Aurora.prototype.draw = draw;
	}
});

test('the Privacy page and the page behind it have the same sky', () => {
	const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
	const page = file('public/privacy.html');
	for (const color of ['#071330', '#22508e', MOON]) assert.ok(page.includes(color), color);
	assert.match(file('src/styles.css'), /\.privacy \{[^}]*linear-gradient\(#071330, #22508e\)/);
});
