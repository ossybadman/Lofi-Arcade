import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { drawAboutScene } from '../src/games/about-scene.js';
import { MORNING, NIGHT } from '../src/games/dawn.js';
import { BlizzardGlide } from '../src/games/glide.js';
import { IcebergHop } from '../src/games/hop.js';
import { drawBust, Portrait } from '../src/games/portrait.js';
import { AvalancheRun } from '../src/games/runner.js';
import { GC, GR } from '../src/games/slide-grid.js';
import { paintBoard, SCENES } from '../src/games/slide-scenes.js';
import { SlipperySlope } from '../src/games/slide.js';
import { grainColor, layGrain, makeGrain, SNOW, TILE } from '../src/games/snow.js';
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

/** How bright a color is under each of the grains. */
const under = (color: string) => {
	const from = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
	const here = makeGrain().map((grain) => {
		const [r, g, b, alpha] = grainColor(grain).map(Math.round);
		return bright([r, g, b].map((one, i) => from[i] + ((one - from[i]) * alpha) / 255));
	});
	return { here, plain: bright(from) };
};

test('on snow it shows softly, and the snow stays bright', () => {
	const { here, plain } = under(SNOW);
	assert.ok(spread(here) > 2.2 && spread(here) < 4.5, `spread ${spread(here).toFixed(1)}`);
	assert.ok(plain - average(here) < 5, `${(plain - average(here)).toFixed(1)} darker`);
	assert.ok(plain - Math.min(...here) < 24, 'no dirt');
	assert.ok(Math.max(...here) - plain < 0.5, 'no glitter');
});

const SURFACES = {
	'snow in the morning': MORNING.snow, 'a sky by day': '#bfe0f6', 'the same high up': '#5f9fd8', 'a sky in the morning': MORNING.sky[2], 'a floe': '#a9d3f2', 'the ice of the cave': '#5ca0c4', 'the same far in': '#1e4270',
	'the mountain': '#4373b8', 'the sea': NIGHT.far, 'the sea close by': NIGHT.near, 'the night sky': NIGHT.sky[0], 'the same low down': NIGHT.sky[4], 'snow under the northern lights': '#1e5c66',
};
test('it is nearly as strong on a sky, on ice, on rock and on water as on snow, and never stronger', () => {
	const snow = spread(under(SNOW).here);
	for (const [what, color] of Object.entries(SURFACES)) {
		const { here, plain } = under(color);
		const much = spread(here) / snow;
		assert.ok(much > 0.6 && much < 1.02, `${what}: ${much.toFixed(2)} of that on snow`);
		assert.ok(Math.abs(average(here) - plain) < 4, `${what} comes out ${(average(here) - plain).toFixed(1)} brighter`);
		assert.ok(Math.max(...here) - plain < 10, `${what}: no stars in it, ${(Math.max(...here) - plain).toFixed(1)}`);
	}
});

type Grain = { tile: unknown; how: string; at: Record<'a' | 'd' | 'e' | 'f', number> };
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
const free = () => Array.from({ length: GR }, () => Array.from({ length: GC }, () => 'ice' as const));
/** Everything else with the grain on it. */
const OTHERS: Record<string, () => Paper> = {
	'Blizzard Glide': () => drawn((c) => game(BlizzardGlide).draw(c, 0, 0)),
	'Slippery Slope': () => drawn((c) => game(SlipperySlope).draw(c, 0, 0)).pictures.map(([what]) => what as Paper).find(({ laid }) => laid.length)!,
	'the circle at the top': () => drawn((c) => drawBust(c, 40)),
	...Object.fromEntries(SCENES.map((scene) => [`the board, ${scene.name}`, () => paintBoard(scene, 2, free()) as unknown as Paper])),
};

test('there is one grain on everything in the arcade, laid on plainly', () => {
	const tiles = new Set<Paper>();
	for (const [where, paint] of [...Object.entries(SNOWS).map(([name, snow]) => [name, () => drawn(snow)] as const), ...Object.entries(OTHERS)]) {
		const { laid } = paint();
		assert.ok(laid.length, `${where} has it`);
		for (const { tile, blend } of laid) assert.ok(tiles.add(tile) && [undefined, 'source-over'].includes(blend as string), where);
	}
	assert.equal(tiles.size, 1);
	const [tile] = tiles;
	assert.deepEqual([tile.width, tile.height], [TILE, TILE]);
	assert.deepEqual([...tile.image!.data.slice(0, 4 * TILE)], [...Uint8ClampedArray.from(makeGrain().slice(0, TILE).flatMap(grainColor))]);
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

type Moving = { state: string; cam: number; camX: number; dist: number; fujiSink(): number; draw(c: C, t: number, dt: number): void };
type Way = [x: number, y: number];
/** What moves in each game: takes its world a step on, and tells where each surface is then, the one farthest away first. All that come after the last one go with it. */
const MOVING: Record<string, { Kind: unknown; at(one: Moving, step: number): Way[] }> = {
	'Avalanche Run': { Kind: AvalancheRun, at: (one, step) => (Object.assign(one, { dist: 1000 + 10 * step, camX: 40 + 25 * step }), [[-one.camX, -one.dist]]) },
	'Snowball Stack': { Kind: SnowballStack, at: (one, step) => ((one.cam = -6000 - 150 * step), [[0, 0], [0, one.fujiSink()], [0, -one.cam]]) },
	'Blizzard Glide': { Kind: BlizzardGlide, at: (one, step) => ((one.dist = 300 + 33 * step), [[0, 0], [-one.dist, 0]]) },
	'Iceberg Hop': { Kind: IcebergHop, at: (one, step) => ((one.camX = 100 + 55 * step), [[0, 0], [-one.camX * 0.2, 0], [-one.camX, 0]]) },
};
const laid = (one: Moving) => drawn((c) => one.draw(c, 0, 0)).laid;

test('whatever moves takes its grain along, and the sky behind it keeps its own', () => {
	for (const [where, { Kind, at }] of Object.entries(MOVING)) {
		const one = game(Kind as never) as unknown as Moving;
		const [a, b] = [0, 1].map((step) => ({ place: at(one, step), laid: laid(one) }));
		assert.ok(a.laid.length >= a.place.length && a.laid.length === b.laid.length, `${where}: ${a.laid.length} surfaces`);
		// a tile starts over after all of its pixels
		const off = (v: number) => Math.abs(v - TILE * Math.round(v / TILE));
		for (const [i, now] of b.laid.entries()) {
			const last = Math.min(i, a.place.length - 1);
			const [x, y] = b.place[last].map((v, k) => 2 * (v - a.place[last][k]));
			const been = a.laid[i];
			assert.ok(off(now.x - been.x - x) <= 1 && off(now.y - been.y - y) <= 1, `${where}, surface ${i}: ${now.x - been.x}, ${now.y - been.y} instead of ${x}, ${y}`);
		}
	}
});

test('every floe in Iceberg Hop has it, the ice under the water too, and the water between them', () => {
	const one = game(IcebergHop) as unknown as Moving & { floes: { x: number }[]; sea: number; vw: number; vh: number };
	const all = laid(one);
	const [, , water, ...ice] = all;
	const ends = (corners: number[][], i: number) => [Math.min, Math.max].map((most) => Math.round(most(...corners.map((p) => p[i]))));
	assert.deepEqual([0, 1].flatMap((i) => ends(water.corners, i)), [0, one.vw, Math.round(one.sea), one.vh].map(Math.round));
	assert.equal(ice.length, 2 * one.floes.length);
});

test('on the way up there is grain on all of the picture, and nowhere twice: still on the sky, moving from the cloud sea down', () => {
	const one = game(SnowballStack) as unknown as Moving;
	const [wide, tall] = [1130, 635];
	for (let cam = 0; cam > -12000; cam -= 250) {
		one.cam = cam;
		// the last one is that of the ground, which covers what is under it
		const all = laid(one).slice(0, -1);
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

test('each land of Slippery Slope has it from side to side and from top to bottom', () => {
	for (const { name, bg } of SCENES) {
		const [far, ...fields] = drawn((c) => bg(c, 1130, 635, 30)).laid;
		assert.deepEqual([0, 1].flatMap((i) => [Math.min, Math.max].map((most) => most(...far.corners.map((p) => p[i])))), [0, 1130, 0, 635], `${name}: what is far away`);
		assert.ok(fields.length >= 1 && fields.length <= 2, `${name}: ${fields.length} fields of snow`);
		for (const { corners } of fields) assert.ok(Math.max(...corners.map(([, y]) => y)) >= 635 && Math.max(...corners.map(([x]) => x)) >= 1130, name);
	}
});

test('the board of Slippery Slope stands on whole pixels of the screen, or its grain would be blurred', () => {
	for (const [wide, tall] of [[1130, 635], [1133.3, 640.7], [871.4, 635.2], [400, 867.1]]) {
		const one = game(SlipperySlope) as unknown as Moving & { resize(w: number, h: number, foot: number): void };
		one.resize(wide, tall, 37);
		const { pictures, placed } = drawn((c) => one.draw(c, 0, 0));
		const at = pictures.map(([what], i) => [what as Paper, placed[i]] as const).filter(([what, [, , w]]) => what.laid?.length && w < wide - 50);
		assert.equal(at.length, 1, 'the board');
		const [x, y] = at[0][1].map((v) => 2 * v);
		assert.ok([x, y].every((v) => Math.abs(v - Math.round(v)) < 1e-6), `${wide} by ${tall}: at ${x}, ${y}`);
	}
});

test('in the menu, during a run, in a pause and at the end it is the very same picture', () => {
	for (const [where, Kind] of Object.entries({ 'Avalanche Run': AvalancheRun, 'Slippery Slope': SlipperySlope, 'Snowball Stack': SnowballStack, 'Blizzard Glide': BlizzardGlide, 'Iceberg Hop': IcebergHop })) {
		const one = game(Kind as never) as unknown as Moving;
		const seen = (state: string) => {
			one.state = state;
			return laid(one).map(({ x, y, corners }) => [x, y, corners]);
		};
		const run = seen('play');
		for (const state of ['idle', 'paused', 'ending', 'over']) assert.deepEqual(seen(state), run, `${where}, ${state}`);
	}
});

test('nothing is laid over the page: panels, buttons and words are plain', () => {
	for (const path of ['src/styles.css', 'src/main.tsx', 'src/App.tsx', 'src/components/GameStage.tsx', 'public/privacy.html']) assert.doesNotMatch(file(path), /mix-blend-mode|--grain|spreadGrain|liftSheet|own-?grain/i, path);
});

test('the Privacy page has the same grain, on its sky and on its snow', () => {
	const page = file('public/privacy.html');
	const code = /const TILE = [\s\S]*?const grainColor = [^\n]*/.exec(page)?.[0];
	assert.ok(code, 'its own copy');
	const copy = new Function(`${code} return { TILE, grain: makeGrain(), grainColor };`)();
	assert.equal(copy.TILE, TILE);
	assert.deepEqual(copy.grain, makeGrain());
	for (const grain of [-1.7, -0.2, 0, 0.6, 3]) assert.deepEqual(copy.grainColor(grain), grainColor(grain));
	assert.equal(page.match(/\blayGrain\(c, /g)?.length, 2);
	// and as big: its canvas has as many pixels as the one of the games
	for (const path of ['public/privacy.html', 'src/components/GameStage.tsx']) assert.match(file(path), /Math\.min\([^\n]*1\.5 : 2[^\n]*devicePixelRatio|Math\.min\(devicePixelRatio[^\n]*1\.5 : 2\)/, path);
});
