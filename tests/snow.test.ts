import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { drawAboutScene } from '../src/games/about-scene.js';
import { BlizzardGlide } from '../src/games/glide.js';
import { IcebergHop } from '../src/games/hop.js';
import { Portrait } from '../src/games/portrait.js';
import { AvalancheRun } from '../src/games/runner.js';
import { SCENES } from '../src/games/slide-scenes.js';
import { SlipperySlope } from '../src/games/slide.js';
import { layGrain, liftSheet, makeGrain, sheetColor, snowColor, SNOW, TILE } from '../src/games/snow.js';
import { SnowballStack } from '../src/games/stack.js';
import { Paper, standInBrowser } from './paper.js';

standInBrowser();
type C = CanvasRenderingContext2D;
const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const drawn = (paint: (c: C) => void) => {
	const paper = new Paper();
	paint(paper.getContext() as C);
	return paper;
};
const average = (all: number[]) => all.reduce((sum, one) => sum + one, 0) / all.length;
const spread = (all: number[]) => Math.sqrt(average(all.map((one) => (one - average0(all)) ** 2)));
const known = new WeakMap<number[], number>();
const average0 = (all: number[]) => known.get(all) ?? (known.set(all, average(all)), known.get(all)!);
/** How bright a color is, from 0 to 255. */
const bright = ([r, g, b]: number[]) => 0.299 * r + 0.587 * g + 0.114 * b;

test('the grain is fine and even: no pixel has to do with the ones beside it, and few are clearly lighter', () => {
	const grain = makeGrain();
	assert.equal(grain.length, TILE * TILE);
	assert.ok(Math.abs(average(grain)) < 0.03, 'as much light as dark');
	assert.ok(Math.abs(spread(grain) - 1) < 0.03);
	for (const step of [1, 2, 3, TILE, TILE + 1, 2 * TILE]) assert.ok(Math.abs(average(grain.map((one, i) => one * grain[(i + step) % grain.length]))) < 0.03, `${step} pixels on`);
	const leans = average(grain.map((one) => one ** 3));
	assert.ok(leans > 0.8 && leans < 1.3, `leans to the light: ${leans.toFixed(2)}`);
	assert.deepEqual(makeGrain(), grain, 'the same on every visit');
});

/** How far a pixel is from the ones around it, measured on Lofi's website: on blue, on bright sky, and where the sky is brightest. */
const THERE = [[137, 6.3], [202, 3.4], [215, 2.6]];
test("the sheet over the page is as strong as the one on Lofi's website, and dims nothing", () => {
	/** What a browser makes of a color under a sheet laid on as "overlay". */
	const overlay = (under: number, [sheet, , , alpha]: number[]) => under + (((under < 127.5 ? (2 * under * sheet) / 255 : 255 - (2 * (255 - under) * (255 - sheet)) / 255) - under) * alpha) / 255;
	for (const [under, there] of THERE) {
		const here = makeGrain().map((grain) => overlay(under, sheetColor(grain).map(Math.round)));
		assert.ok(Math.abs(spread(here) - there) < 0.7, `on ${under}: ${spread(here).toFixed(1)}, there ${there}`);
		assert.ok(Math.abs(average(here) - under) < 0.5, `on ${under} it comes out as ${average(here).toFixed(1)}`);
	}
	// a browser that does not blend shows it as it is, so it has to be nearly clear
	const alphas = makeGrain().map((grain) => sheetColor(grain)[3] / 255);
	assert.ok(average(alphas) < 0.05 && Math.max(...alphas) < 0.4, `${average(alphas).toFixed(3)}, at most ${Math.max(...alphas).toFixed(2)}`);
});

test('on snow the same grain shows softly, and the snow stays bright', () => {
	const snow = [1, 3, 5].map((i) => parseInt(SNOW.slice(i, i + 2), 16));
	const here = makeGrain().map((grain) => {
		const [r, g, b, alpha] = snowColor(grain);
		return bright([r, g, b].map((one, i) => snow[i] + ((one - snow[i]) * alpha) / 255));
	});
	assert.ok(spread(here) > 2.2 && spread(here) < 4.5, `spread ${spread(here).toFixed(1)}`);
	assert.ok(bright(snow) - average(here) < 5, `${(bright(snow) - average(here)).toFixed(1)} darker`);
	assert.ok(bright(snow) - Math.min(...here) < 24, 'no dirt');
	// the sheet shows on dark snow by itself; white grains on top of it would glitter
	for (const grain of [0.5, 2, 5]) assert.equal(snowColor(grain)[3], 0);
});

type Grain = { tile: unknown; how: string; at: Record<'a' | 'd' | 'e' | 'f', number> };
const grains = (paper: Paper) => paper.colors.filter((color): color is Grain => (color as Grain)?.how === 'repeat');
/** The first row of a tile, to tell the grain of the snow from the one of the sheet. */
const row = (color: (grain: number) => number[]) => String([...Uint8ClampedArray.from(makeGrain().slice(0, TILE).flatMap(color))]);
const isSheet = (tile: Paper) => String([...tile.image!.data.slice(0, 4 * TILE)]) === row(sheetColor);
/** A game the moment its run starts. */
const game = (Kind: new (host: never) => object, more: object = {}) => {
	const one = new Kind({ sfx: new Proxy({}, { get: () => () => undefined }), onOver() {} } as never) as { resize(w: number, h: number, foot: number): void; start(): void; update(dt: number): void; draw(c: C, t: number, dt: number): void };
	one.resize(1130, 635, 37);
	one.start();
	one.update(1 / 60);
	return Object.assign(one, more);
};
const SNOWS: Record<string, (c: C) => void> = {
	'Avalanche Run': (c) => game(AvalancheRun).draw(c, 0, 0),
	'Snowball Stack': (c) => game(SnowballStack).draw(c, 0, 0),
	'Iceberg Hop': (c) => game(IcebergHop).draw(c, 0, 0),
	...Object.fromEntries(SCENES.map((scene) => [`Slippery Slope, ${scene.name}`, (c: C) => scene.bg(c, 1130, 635, 30)])),
	'the About card': (c) => drawAboutScene(c, 400, 150, 0),
	'the picture in the menu': (c) => new Portrait().draw(c, 208, 410, 0, 9),
};

test('all snow in the arcade has one and the same grain', () => {
	const tiles = new Set<unknown>();
	for (const [where, paint] of Object.entries(SNOWS)) {
		const all = drawn(paint).laid.filter(({ tile }) => !isSheet(tile));
		assert.ok(all.length, `${where} has it`);
		for (const { tile } of all) tiles.add(tile);
	}
	assert.equal(tiles.size, 1);
	const [tile] = tiles as Set<Paper>;
	assert.deepEqual([tile.width, tile.height], [TILE, TILE]);
	assert.equal(String([...tile.image!.data.slice(0, 4 * TILE)]), row(snowColor));
});

test('its soft patches have one shape everywhere', () => {
	for (const [where, paint] of Object.entries(SNOWS)) {
		// two ovals each: the second one smaller, a little to the right and higher
		const { ovals } = drawn(paint);
		const pairs = ovals.filter(([x, y, rx, ry], i) => {
			const [x2, y2, rx2, ry2] = ovals[i + 1] ?? [];
			const size = rx / 1.4;
			const near = (a: number, b: number) => Math.abs(a - b) < 0.02 * size;
			return near(ry, size * 0.45) && near(x2 - x, size * 0.7) && near(y - y2, size * 0.15) && near(rx2, size * 0.8) && near(ry2, size * 0.35);
		});
		assert.ok(pairs.length >= 2, `${where}: ${pairs.length}`);
	}
});

test('the grain is as sharp as the screen, and slides with the snow in whole pixels', () => {
	const whole = (v: number) => Math.abs(v - Math.round(v)) < 1e-6;
	try {
		for (const [ratio, size] of [[1, 1], [1.25, 1], [1.5, 2], [2, 2], [3, 2]])
			for (const scale of [0.4, 1.275, 0.93]) {
				Object.assign(globalThis, { devicePixelRatio: ratio });
				const paper = new Paper();
				const c = paper.getContext() as C;
				c.translate(31.7, -12.4);
				c.scale(scale, scale);
				const { a, d, e, f } = c.getTransform();
				/** Where the corner of the tile is on the screen. */
				const corner = (x?: number, y?: number) => {
					layGrain(c, new Path2D(), x, y);
					const { at } = paper.colors.at(-1) as Grain;
					assert.ok(Math.abs(at.a * a - size) < 1e-6 && Math.abs(at.d * d - size) < 1e-6, `${ratio}: a grain is ${at.a * a} pixels`);
					return [at.e * a + e, at.f * d + f];
				};
				const [still, moved] = [corner(), corner(100.3, -5000.7)];
				for (const one of [...still, ...moved]) assert.ok(whole(one), `${one}`);
				const round = (v: number) => ((Math.round(v) % (TILE * size)) + TILE * size) % (TILE * size);
				assert.ok(Math.abs(round(moved[0] - still[0]) - round(100.3 * a)) <= 1, 'it goes along sideways');
				assert.ok(Math.abs(round(moved[1] - still[1]) - round(-5000.7 * d)) <= 1, 'and up and down');
			}
	} finally {
		Object.assign(globalThis, { devicePixelRatio: undefined });
	}
});

test('a browser does not blur the grain where it makes it bigger', () => {
	const seen: boolean[] = [];
	const c = { imageSmoothingEnabled: true, getTransform: () => ({ a: 2, d: 2, e: 0, f: 0 }), createPattern: () => ({ setTransform() {} }), fill() { seen.push(this.imageSmoothingEnabled); } };
	layGrain(c as never, new Path2D());
	assert.deepEqual([...seen, c.imageSmoothingEnabled], [false, true]);
});

test('the slope takes its grain along', () => {
	const run = game(AvalancheRun) as unknown as { dist: number; draw(c: C, t: number, dt: number): void };
	const at = (dist: number) => {
		run.dist = dist;
		return grains(drawn((c) => run.draw(c, 0, 0)))[0].at.f * 2;
	};
	assert.equal(at(1000) - at(1010), 20);
});

/** The two games in which whole walls of rock and ice move past: takes theirs a step on, and tells where it is then. */
const MOVING: Record<string, { Kind: unknown; at(one: Moving, step: number): [x: number, y: number] }> = {
	'Snowball Stack': { Kind: SnowballStack, at: (one, step) => ((one.cam = -6000 - 150 * step), [0, one.fujiSink()]) },
	'Blizzard Glide': { Kind: BlizzardGlide, at: (one, step) => ((one.dist = 300 + 33 * step), [-one.dist, 0]) },
};
type Moving = { state: string; cam: number; dist: number; ownGrain?: boolean; fujiSink(): number; draw(c: C, t: number, dt: number): void };
const sheets = (one: Moving) => drawn((c) => one.draw(c, 0, 0)).laid.filter(({ tile }) => isSheet(tile));

test('the mountain and the ice take their grain along as they pass, and the sky behind them keeps its own', () => {
	for (const [where, { Kind, at }] of Object.entries(MOVING)) {
		const one = game(Kind as never) as unknown as Moving;
		const [a, b] = [0, 1].map((step) => ({ place: at(one, step), laid: sheets(one) }));
		assert.ok(a.laid.length >= 2 && a.laid.length === b.laid.length, `${where}: the sky and what is in front of it`);
		assert.deepEqual([b.laid[0].x - a.laid[0].x, b.laid[0].y - a.laid[0].y], [0, 0], `${where}: the sky`);
		const [x, y] = b.place.map((v, i) => 2 * (v - a.place[i]));
		assert.ok(Math.abs(x) + Math.abs(y) > 20, `${where}: it did move`);
		// a tile starts over after all of its pixels
		const off = (v: number) => Math.abs(v - TILE * Math.round(v / TILE));
		for (const [i, one] of b.laid.entries()) if (i) assert.ok(off(one.x - a.laid[i].x - x) <= 1 && off(one.y - a.laid[i].y - y) <= 1, `${where}: ${one.x - a.laid[i].x}, ${one.y - a.laid[i].y} instead of ${x}, ${y}`);
		// blended in just like the sheet of the page
		for (const { blend } of a.laid) assert.equal(blend, 'overlay');
	}
});

test('on the way up there is grain on all of the picture, and nowhere twice: still on the sky, moving from the cloud sea down', () => {
	const one = game(SnowballStack) as unknown as Moving;
	const [wide, tall] = [1130, 635];
	for (let cam = 0; cam > -12000; cam -= 250) {
		one.cam = cam;
		const all = sheets(one);
		const past = all.at(-1)!.corners;
		// the box that is as wide as the view
		const top = Math.min(...past.filter(([x]) => x <= 0).map(([, y]) => y));
		assert.ok(past.some(([x, y]) => x >= wide && Math.abs(y - top) < 0.01), `${cam}: from side to side`);
		assert.ok(Math.max(...past.map(([, y]) => y)) > tall - 0.01 || top >= tall, `${cam}: down to the ground`);
		const sky = all.length > 1 ? all[0].corners : [];
		assert.equal(all.length, top > 0 ? 2 : 1, `${cam}: the sky shows ${top}`);
		if (sky.length) assert.deepEqual([0, 1].flatMap((i) => [Math.min, Math.max].map((most) => Math.round(most(...sky.map((p) => p[i]))))), [0, wide, 0, Math.round(top)], `${cam}: the sky ends where the clouds start`);
	}
});

test('a game does so only while its world moves; before, after and in a pause the still sheet of the page is on', () => {
	for (const [where, { Kind }] of Object.entries(MOVING)) {
		const one = game(Kind as never) as unknown as Moving;
		for (const [state, own] of [['idle', false], ['play', true], ['paused', false], ['ending', true], ['over', false]] as const) {
			one.state = state;
			assert.equal(!!one.ownGrain, own, `${where}, ${state}`);
			assert.equal(sheets(one).length > 0, own, `${where}, ${state}: never twice, never missing`);
		}
	}
	for (const Kind of [AvalancheRun, IcebergHop, SlipperySlope]) {
		const one = game(Kind as never) as unknown as Moving;
		assert.ok(!one.ownGrain && !sheets(one).length, Kind.name);
	}
});

test('the page takes its sheet off for just as long, in the very same picture', () => {
	const root = new Set<string>();
	const { document } = globalThis;
	Object.assign(globalThis, { document: { documentElement: { toggleAttribute: (name: string, on: boolean) => (on ? root.add(name) : root.delete(name)) } } });
	try {
		liftSheet(true);
		const [name, ...more] = root;
		assert.ok(name && !more.length);
		assert.match(file('src/styles.css'), new RegExp(`\\[${name}\\] \\.app::after \\{ display: none; \\}`));
		liftSheet(false);
		assert.equal(root.size, 0);
	} finally {
		Object.assign(globalThis, { document });
	}
	assert.match(file('src/components/GameStage.tsx'), /liftSheet\(!!g\.ownGrain\);\s*g\.draw\(/);
});

test('one still sheet of it lies over the whole page, and lets every touch through', () => {
	const css = file('src/styles.css');
	const rule = /\.app::after[^{]*\{([^}]*)\}/.exec(css)?.[1] ?? '';
	for (const part of ['position: absolute', 'inset: 0', 'pointer-events: none', 'mix-blend-mode: overlay', 'background: var(--grain)']) assert.ok(rule.includes(part), part);
	const height = Number(/z-index: (\d+)/.exec(rule)?.[1]);
	for (const [, other] of css.replace(rule, '').matchAll(/z-index: (\d+)/g)) assert.ok(Number(other) < height, `over ${other}`);
	assert.match(file('src/main.tsx'), /spreadGrain\(\)/);
});

test('the Privacy page has the same grain', () => {
	const page = file('public/privacy.html');
	const code = /const TILE = [\s\S]*?const snowColor = [^\n]*/.exec(page)?.[0];
	assert.ok(code, 'its own copy');
	const copy = new Function(`${code} return { TILE, grain: makeGrain(), sheetColor, snowColor };`)();
	assert.equal(copy.TILE, TILE);
	assert.deepEqual(copy.grain, makeGrain());
	for (const grain of [-1.7, -0.2, 0, 0.6, 3]) assert.deepEqual([copy.sheetColor(grain), copy.snowColor(grain)], [sheetColor(grain), snowColor(grain)]);
	const sheet = /body::after \{([^}]*)\}/.exec(page)?.[1] ?? '';
	for (const part of ['position: fixed', 'inset: 0', 'pointer-events: none', 'mix-blend-mode: overlay', 'background: var(--grain)']) assert.ok(sheet.includes(part), part);
});
