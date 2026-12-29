import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FUJI_HEIGHT, Fuji } from '../src/games/fuji.js';
import { IcebergHop } from '../src/games/hop.js';
import { AvalancheRun, avalancheSpeed, slopeSpeed } from '../src/games/runner.js';
import { Paper, standInBrowser } from './paper.js';

const sfx = new Proxy({}, { get: () => () => undefined });

test('Avalanche Run: the avalanche is always slower than Lofi, and long runs never get harder', () => {
	for (let t = 0; t <= 1200; t++) assert.ok(slopeSpeed(t) - avalancheSpeed(t) >= 40, `after ${t} s`);
	assert.equal(avalancheSpeed(1200), avalancheSpeed(75));
});

test('Avalanche Run: a crash at full speed costs at most 40% of the lead, and Lofi gets it back', () => {
	const game = new AvalancheRun({ sfx, onOver() {} } as never);
	game.resize(1130, 635);
	game.start();
	const run = game as unknown as { t: number; speed: number; gap: number; py: number; px: number; objs: object[] };
	const full = 170;
	Object.assign(run, { t: 100, speed: 540, gap: full, strew() {} });
	run.objs = [{ type: 'tree', x: run.px, y: run.py, s: 1, vx: 0, rot: 0 }];
	let least = full;
	for (let i = 0; i < 60 * 12; i++) {
		game.update(1 / 60);
		least = Math.min(least, run.gap);
	}
	assert.ok(least < full, 'the crash costs something');
	assert.ok(least >= full * 0.6, `the lead fell to ${least}`);
	assert.equal(run.gap, full);
});

test('Avalanche Run: "Caught!" never pops up, and no word is left behind the end screen', () => {
	for (let run = 0; run < 5; run++) {
		let over = false;
		const game = new AvalancheRun({ sfx, onOver: () => (over = true) } as never);
		const words = () => (game as unknown as { texts: { txt: string }[] }).texts.map((word) => word.txt);
		game.resize(1130, 635);
		game.start();
		for (let i = 0; i < 60 * 600 && !over; i++) {
			game.update(1 / 60);
			assert.ok(!words().includes('Caught!'), 'the heading of the end screen already says it');
		}
		assert.ok(over, 'the avalanche catches a player who never steers');
		assert.deepEqual(words(), []);
	}
});

test('Iceberg Hop: the ice keeps its old size, and starts whole and still', () => {
	for (let run = 0; run < 50; run++) {
		const game = new IcebergHop({ sfx, onOver() {} } as never);
		game.resize(6000, 635);
		game.start();
		game.update(1 / 60);
		const { floes } = game as unknown as { floes: { id: number; w: number; cracked: boolean; drift: number }[] };
		assert.ok(floes.length > 30);
		for (const f of floes.slice(1)) {
			assert.ok(f.w >= 40 && f.w <= 112, `floe ${f.id} is ${f.w} wide`);
			if (f.id <= 14) assert.ok(!f.cracked, `floe ${f.id} is whole`);
			if (f.id <= 20) assert.equal(f.drift, 0, `floe ${f.id} stays put`);
		}
	}
});

test('Snowball Stack: Mount Fuji keeps its height and its width', () => {
	// the mountain is cut out along its outline first, so the lines drawn before the first clip are that outline
	const outline: [x: number, depth: number][] = [];
	let cut = false;
	const paper: object = new Proxy({}, {
		get: (_, name) => (x: number, depth: number) => {
			if (name === 'clip') cut = true;
			if (name === 'lineTo' && !cut) outline.push([x, depth]);
			if (name === 'createImageData') return { data: new Uint8ClampedArray(x * depth * 4) };
			return name === 'getTransform' ? { a: 1, d: 1, e: 0, f: 0 } : paper;
		},
		set: () => true,
	});
	standInBrowser();
	Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => paper }) } });
	new Fuji().draw(paper as never, 6000, 600, 0, 0);

	assert.equal(FUJI_HEIGHT, 2400);
	for (const [depth, half] of [[300, 173], [1200, 674], [2400, 2580]]) {
		const reach = outline.filter(([, d]) => Math.abs(d - depth) <= 6).map(([x]) => Math.abs(x));
		assert.ok(Math.abs(Math.max(...reach) - half) < half * 0.03, `${depth} below the summit it reaches ${Math.max(...reach)}, not ${half}`);
	}
});

test('Iceberg Hop: while Lofi is in the water, his picture is made once, and not again for every frame', () => {
	standInBrowser();
	let made = 0;
	const make = document.createElement.bind(document);
	document.createElement = ((name: string) => {
		// a canvas is empty again whenever its width is set, and it cuts the width down to whole pixels
		let wide = 300;
		return Object.defineProperty(make(name), 'width', { get: () => wide, set: (w: number) => void (made++, (wide = Math.trunc(w))) });
	}) as never;
	const game = new IcebergHop({ sfx, onOver() {} } as never);
	game.resize(423.4, 916.2);
	game.start();
	const lofi = game as unknown as { drawLofi(c: unknown, x: number, t: number, inWater: boolean): void };
	const c = new Paper().getContext();
	made = 0;
	for (let i = 0; i < 5; i++) lofi.drawLofi(c, 100, i / 60, true);
	assert.equal(made, 1);
});
