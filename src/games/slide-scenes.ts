/**
 * The ten scenes of Slippery Slope. The day goes by as the puzzles do, from sunrise to the northern lights.
 * A scene is the land behind the board, its tiles, the thing that stands in his way, its door, buttons and hearts.
 */
import { ell, label, reduceMotion, rrect } from './draw';
import { drawLofiTree, drawSnowman, drawWhiteTree } from './lofi-art';
import * as blocks from './slide-blocks';
import { BH, BW, BX, BY, CELL, GC, GR, GX, GY, type Box, type Cell } from './slide-grid';
import { drawCabin, drawPeak } from './valley';

type C = CanvasRenderingContext2D;
/** The height of the ground at a place across the view. */
type Ground = (x: number) => number;
type Stops = readonly (readonly [at: number, color: string])[];

interface Board {
	/** its frame: color, line, how round it is, and the shade it throws */
	rim: string;
	line: string;
	wide: number;
	corner: number;
	shade?: { x: number; y: number; color: string };
	/** what shows between the tiles */
	bed: string;
	/** a tile from top to bottom, and the edge under it */
	tile(x: number, y: number): readonly [top: string, bottom: string];
	lip: string;
	/** anything more on a tile, whose top left corner is at (px, py) */
	more?(c: C, px: number, py: number, x: number, y: number): void;
}
interface Pill {
	on: readonly [fill: string, line: string | null, words: string];
	off: readonly [fill: string, line: string | null, words: string];
}
export interface Scene {
	name: string;
	/** True when the bottom of the scene is bright snow. */
	snowy: boolean;
	/** foot is how far up the footer's words reach. */
	bg(c: C, vw: number, vh: number, foot: number): void;
	/** Anything that moves, drawn every frame over the background, which is drawn once. */
	live?(c: C, vw: number, vh: number, t: number): void;
	board: Board;
	block: blocks.Block;
	door: blocks.DoorLook;
	/** The marks he leaves where he slides. */
	trail: string;
	button: Pill;
	/** The hearts: fill and outline while a heart is left, and once it is spent. */
	heart: { full: string; line: string; empty: string; emptyLine: string; glow?: string };
}

// ---------- what the land is made of ----------

/** A fixed random sequence, so the scenery looks the same on every visit. */
function sequence(seed: number) {
	return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const some = sequence(3);
/** Iceberg Hop's stars: position as a fraction of the sky, size, and their own twinkle phase and pace. */
const STARS = Array.from({ length: 80 }, () => ({ x: some(), y: some(), r: 0.5 + some(), tw: some() * 6, sp: 0.6 + some() * 0.9 }));
/** Soft patches on the snow in two staggered rows, evenly spaced so they never touch. */
const PATCHES = Array.from({ length: 9 }, (_, i) => ({ at: (i + 0.5) / 9 + (some() - 0.5) * 0.03, depth: i % 2 ? 0.62 : 0.3, size: 11 + some() * 5 }));

function sky(c: C, vw: number, vh: number, down: number, stops: Stops) {
	const g = c.createLinearGradient(0, 0, 0, vh * down);
	for (const [at, color] of stops) g.addColorStop(at, color);
	c.fillStyle = g;
	c.fillRect(0, 0, vw, vh);
}
/** Light around something, gone at r. */
function shine(c: C, x: number, y: number, r: number, rgb: string, alpha: number) {
	const g = c.createRadialGradient(x, y, 0, x, y, r);
	g.addColorStop(0, `rgba(${rgb},${alpha})`);
	g.addColorStop(1, `rgba(${rgb},0)`);
	c.fillStyle = g;
	c.fillRect(x - r, y - r, r * 2, r * 2);
}
function disc(c: C, x: number, y: number, r: number, color: string) {
	c.fillStyle = color;
	ell(c, x, y, r, r);
}

/** Iceberg Hop's snow grain: a tile of tiny light and dark specks, repeated over the snow. */
function snowGrain(c: C) {
	const tile = document.createElement('canvas');
	tile.width = tile.height = 120;
	const g = tile.getContext('2d');
	if (!g) return null;
	const r = sequence(7);
	for (let i = 0; i < 1400; i++) {
		const light = r() < 0.55;
		g.fillStyle = light ? `rgba(236,244,255,${(0.06 + r() * 0.1).toFixed(3)})` : `rgba(120,130,148,${(0.06 + r() * 0.08).toFixed(3)})`;
		const sz = r() < 0.85 ? 1 : 2;
		g.fillRect(Math.floor(r() * 120), Math.floor(r() * 120), sz, sz);
	}
	return c.createPattern(tile, 'repeat');
}
/** A snowfield in Iceberg Hop's style: snow with a fine grain and soft patches, and a band of light along its top. */
function snowfield(c: C, vw: number, vh: number, top: Ground, color = '#e8f1fc', band = '#c9dbf0', patch = 'rgba(140,160,195,.1)') {
	const shape = new Path2D();
	shape.moveTo(0, vh);
	for (let x = 0; x <= vw + 8; x += 8) shape.lineTo(x, top(x));
	shape.lineTo(vw + 8, vh);
	shape.closePath();
	c.fillStyle = color;
	c.fill(shape);
	const grain = snowGrain(c);
	if (grain) {
		c.fillStyle = grain;
		c.fill(shape);
	}
	c.save();
	c.clip(shape);
	c.fillStyle = patch;
	for (const p of PATCHES) {
		const x = p.at * vw;
		ell(c, x, top(x) + (vh - top(x)) * p.depth, p.size * 2.2, p.size * 0.4);
	}
	c.strokeStyle = band;
	c.lineWidth = 4;
	c.lineJoin = 'round';
	c.beginPath();
	for (let x = 0; x <= vw + 8; x += 8) {
		if (x) c.lineTo(x, top(x) + 2);
		else c.moveTo(x, top(x) + 2);
	}
	c.stroke();
	c.restore();
}

/** Real pines on the ground, from the back to the front: where, how big, and which ones are white. */
type Pine = readonly [at: number, size: number, white?: 1];
function pines(c: C, vw: number, ground: Ground, all: readonly Pine[], sink = 6) {
	for (const [at, size, white] of all) (white ? drawWhiteTree : drawLofiTree)(c, at * vw, ground(at * vw) + sink * size, size);
}
/** A wood far away in one color: rows of pines along the ground. */
function wood(c: C, vw: number, ground: Ground, tall: number, color: string, seed: number) {
	const r = sequence(seed);
	c.fillStyle = color;
	c.beginPath();
	for (let x = -tall * 0.3; x < vw + tall * 0.3; x += tall * (0.2 + r() * 0.24)) {
		const h = tall * (0.62 + r() * 0.38);
		const w = h * 0.24;
		const y = ground(x) + 5;
		const side: [number, number][] = [[0.42, 0.66], [0.24, 0.66], [0.72, 0.36], [0.44, 0.36], [1, 0]];
		c.moveTo(x, y - h);
		for (const [a, b] of side) c.lineTo(x + w * a, y - h * b);
		for (const [a, b] of [...side].reverse()) c.lineTo(x - w * a, y - h * b);
		c.closePath();
	}
	c.fill();
}
/** Paint something and lay a color over it, but not over what is behind it: pines in the light of the evening. */
function tinted(c: C, vw: number, vh: number, color: string, paint: (g: C) => void) {
	const k = c.getTransform().a || 1;
	const sheet = document.createElement('canvas');
	sheet.width = Math.ceil(vw * k);
	sheet.height = Math.ceil(vh * k);
	const g = sheet.getContext('2d');
	if (!g) return;
	g.scale(k, k);
	paint(g);
	g.globalCompositeOperation = 'source-atop';
	g.fillStyle = color;
	g.fillRect(0, 0, vw, vh);
	c.drawImage(sheet, 0, 0, vw, vh);
}

/** Snowball Stack's soft clouds: rows of round puffs that drift left to right and slowly change shape. */
const CLOUDS = [[0.1, 0.26, 130], [0.55, 0.3, 110], [0.85, 0.24, 150], [0.32, 0.44, 100], [0.72, 0.48, 120]].map(([x, y, w], i) => {
	const r = sequence(11 + i);
	const speed = 10 + r() * 8;
	const puffs = Array.from({ length: 8 }, (_, j) => ({
		dx: (j / 7 - 0.5) * 1.5 + (r() - 0.5) * 0.2,
		dy: -Math.sin((j / 7) * Math.PI) * 0.25 + (r() - 0.5) * 0.1,
		size: 0.4 + Math.sin((j / 7) * Math.PI) * 0.35 + r() * 0.1,
		phase: r() * 6,
	}));
	return { x, y, w, speed, puffs };
});
const sprites = new Map<string, HTMLCanvasElement>();
/** One round puff of a color, given as `r,g,b`. */
function puff(rgb: string) {
	let sprite = sprites.get(rgb);
	if (sprite) return sprite;
	sprite = document.createElement('canvas');
	sprite.width = sprite.height = 128;
	const c = sprite.getContext('2d');
	if (c) {
		const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
		for (const [at, a] of [[0, 1], [0.72, 1], [0.86, 0.55], [1, 0]]) g.addColorStop(at, `rgba(${rgb},${a})`);
		c.fillStyle = g;
		c.fillRect(0, 0, 128, 128);
	}
	sprites.set(rgb, sprite);
	return sprite;
}
/** The clouds, in their light color with a darker underside. `flat` makes them thinner. */
function clouds(c: C, vw: number, vh: number, t: number, light = '255,255,255', dark = '214,229,246', { from = 0, flat = 1, high = 0 } = {}) {
	const tt = reduceMotion ? 0 : t;
	const margin = 200;
	const span = vw + 2 * margin;
	for (const cl of CLOUDS.slice(from)) {
		const x = ((((cl.x * vw + tt * cl.speed + margin) % span) + span) % span) - margin;
		const y = (cl.y - high) * vh;
		for (const [rgb, drop] of [[dark, 0.18], [light, 0]] as const)
			for (const p of cl.puffs) {
				const s = cl.w * p.size * 0.45 * (1 + 0.1 * Math.sin(tt * 0.35 + p.phase));
				const h = s * flat;
				c.drawImage(puff(rgb), x + p.dx * cl.w + Math.sin(tt * 0.25 + p.phase) * 5 - s, y + p.dy * cl.w * 0.5 * flat - h * 0.5 + h * drop, s * 2, h);
			}
	}
}
/** The stars, each fading almost out and back in at its own pace. `clear` is a place without any: the moon. */
function stars(c: C, vw: number, vh: number, t: number, down: number, much = 1, clear?: readonly [x: number, y: number, r: number]) {
	const tt = reduceMotion ? 0 : t;
	c.fillStyle = '#ffffff';
	for (const s of STARS) {
		const [x, y] = [s.x * vw, s.y * vh * down];
		if (clear && Math.hypot(x - clear[0], y - clear[1]) < clear[2]) continue;
		c.globalAlpha = (0.5 + s.r * 0.3) * (0.08 + 0.92 * (0.5 + 0.5 * Math.sin(tt * s.sp + s.tw))) * much * (much < 1 ? 1 - s.y : 1);
		ell(c, x, y, s.r, s.r);
	}
	c.globalAlpha = 1;
}
/** A few birds far off, crossing the sky. */
function birds(c: C, vw: number, vh: number, t: number, color: string) {
	const tt = reduceMotion ? 6 : t;
	c.strokeStyle = color;
	c.lineWidth = 1.7;
	c.lineCap = c.lineJoin = 'round';
	for (const [dx, dy, s, beat] of [[0, 0, 1, 0], [-26, 12, 0.85, 1.3], [-46, -4, 0.8, 2.4], [-70, 15, 0.7, 3.1]]) {
		const span = vw + 260;
		const x = ((vw * 0.3 + tt * 13 + dx) % span) - 60;
		const y = vh * 0.2 + dy + Math.sin(tt * 0.5 + beat) * 4;
		const up = Math.sin(tt * 5 + beat) * 3.4 * s;
		c.beginPath();
		c.moveTo(x - 8 * s, y - up);
		c.quadraticCurveTo(x - 3.6 * s, y - 3.4 * s - up * 0.4, x, y);
		c.quadraticCurveTo(x + 3.6 * s, y - 3.4 * s - up * 0.4, x + 8 * s, y - up);
		c.stroke();
	}
	c.lineCap = 'butt';
}
/** Smoke that rises from the chimney of a cabin of size s with its foot at (x, y). */
function smoke(c: C, x: number, y: number, s: number, t: number, rgb: string) {
	const tt = reduceMotion ? 2 : t;
	for (let i = 0; i < 6; i++) {
		const k = (tt * 0.14 + i / 6) % 1;
		const r = (3 + 9 * k) * s;
		c.globalAlpha = 0.6 * Math.min(1, k * 6) * (1 - k);
		c.drawImage(puff(rgb), x + (16.5 + Math.sin(tt * 0.6 + i * 1.7) * 3 * k + 16 * k * k) * s - r, y - (43 + 44 * k) * s - r, r * 2, r * 2);
	}
	c.globalAlpha = 1;
}
/** The window of a cabin with its light on, over a cabin in the dark. */
function lit(c: C, x: number, y: number, s: number) {
	shine(c, x + 12 * s, y - 9 * s, 34 * s, '255,206,110', 0.55);
	c.fillStyle = '#ffdc7c';
	c.fillRect(x + 6 * s, y - 13 * s, 12 * s, 8 * s);
	c.strokeStyle = 'rgba(70,40,40,.8)';
	c.lineWidth = Math.max(1, s);
	c.beginPath();
	c.moveTo(x + 12 * s, y - 13 * s);
	c.lineTo(x + 12 * s, y - 5 * s);
	c.moveTo(x + 6 * s, y - 9 * s);
	c.lineTo(x + 18 * s, y - 9 * s);
	c.stroke();
}
/** Light that falls through the air in wide slanted beams. */
function beams(c: C, vw: number, vh: number, rgb: string, alpha: number, slant: number, all: readonly (readonly [at: number, w: number])[]) {
	c.save();
	c.transform(1, 0, slant, 1, 0, 0);
	for (const [at, w] of all) {
		const x = at * vw;
		const g = c.createLinearGradient(x, 0, x + w, 0);
		for (const [k, a] of [[0, 0], [0.5, alpha], [1, 0]]) g.addColorStop(k, `rgba(${rgb},${a})`);
		c.fillStyle = g;
		c.fillRect(x, 0, w, vh);
	}
	c.restore();
}

// ---------- where it is ----------

/** Sunrise: the sun comes up behind the hills, and everything is pink. */
const EARLY_BACK = (vh: number): Ground => (x) => vh * 0.71 + Math.sin(x * 0.0046 + 2.2) * 20;
function sunrise(c: C, vw: number, vh: number) {
	sky(c, vw, vh, 0.74, [[0, '#8db1e6'], [0.42, '#e6c3dc'], [0.72, '#ffcfb8'], [1, '#ffe6c0']]);
	const [sx, sy] = [vw * 0.17, vh * 0.655];
	shine(c, sx, sy, Math.max(260, vh * 0.62), '255,222,160', 0.9);
	c.fillStyle = 'rgba(255,246,214,.16)';
	for (let i = 0; i < 9; i++) {
		const a = Math.PI + (i + 0.5) * (Math.PI / 9);
		c.beginPath();
		c.moveTo(sx, sy);
		c.lineTo(sx + Math.cos(a - 0.07) * vw, sy + Math.sin(a - 0.07) * vw);
		c.lineTo(sx + Math.cos(a + 0.07) * vw, sy + Math.sin(a + 0.07) * vw);
		c.fill();
	}
	disc(c, sx, sy, 46, '#fffaf0');
	const foot = vh * 0.75;
	for (const [at, w, h] of [[0.985, 0.17, 0.3], [0.7, 0.13, 0.19], [0.86, 0.19, 0.37], [0.4, 0.11, 0.12]]) drawPeak(c, vw * at, foot, vh * w * 1.5, vh * h, '#fff0ea', '#d5aed0');
	const back = EARLY_BACK(vh);
	snowfield(c, vw, vh, back, '#f8dfe8', '#fff3e6', 'rgba(190,120,160,.12)');
	tinted(c, vw, vh, 'rgba(255,150,150,.2)', (g) => pines(g, vw, back, [[0.045, 0.8], [0.075, 0.66, 1], [0.3, 0.6], [0.325, 0.76, 1], [0.655, 0.78], [0.685, 0.64, 1], [0.93, 0.7, 1], [0.96, 0.86]]));
	snowfield(c, vw, vh, (x) => vh * 0.85 + Math.sin(x * 0.004 + 3) * 18, '#fff3f2', '#ffd9cf', 'rgba(200,130,160,.12)');
}

/** Morning: a wood, with the light falling through it. */
function morning(c: C, vw: number, vh: number) {
	sky(c, vw, vh, 0.76, [[0, '#86cdf0'], [0.6, '#d3eef4'], [1, '#f6fcee']]);
	shine(c, vw * 0.08, 0, Math.max(300, vh * 0.85), '255,250,224', 0.95);
	wood(c, vw, (x) => vh * 0.7 + Math.sin(x * 0.005) * 10, vh * 0.2, '#b9ddd8', 5);
	wood(c, vw, (x) => vh * 0.745 + Math.sin(x * 0.006 + 2) * 10, vh * 0.23, '#8cc2b6', 9);
	wood(c, vw, (x) => vh * 0.79 + Math.sin(x * 0.005 + 4) * 10, vh * 0.25, '#5f9f8d', 17);
	const mist = c.createLinearGradient(0, vh * 0.55, 0, vh * 0.82);
	mist.addColorStop(0, 'rgba(240,252,246,0)');
	mist.addColorStop(1, 'rgba(240,252,246,.75)');
	c.fillStyle = mist;
	c.fillRect(0, vh * 0.55, vw, vh * 0.3);
	const ground: Ground = (x) => vh * 0.815 + Math.sin(x * 0.0045 + 1) * 14;
	snowfield(c, vw, vh, ground, '#f1faf7', '#cfe8e1', 'rgba(110,170,160,.12)');
	const big = Math.min(1, vw / 900);
	pines(c, vw, ground, [[0.215, 1.1], [0.27, 0.8, 1], [0.735, 0.95], [0.795, 1.25, 1], [0.135, 1.75, 1], [0.05, 2.5], [0.87, 1.8], [0.965, 2.7]].map(([at, s, w]) => [at, s * big, w as 1]), 11);
	beams(c, vw, vh, '255,255,232', 0.3, -0.62, [[0.16, 110], [0.42, 70], [0.6, 150], [0.95, 90], [1.25, 130]]);
}

/** Winter day: blue sky, two snowy hills with Avalanche Run's pines. */
function winterDay(c: C, vw: number, vh: number) {
	sky(c, vw, vh, 1, [[0, '#5f9fd8'], [1, '#bfe0f6']]);
	const back: Ground = (x) => vh * 0.7 + Math.sin(x * 0.004 + 1) * 26;
	snowfield(c, vw, vh, back, '#dde9f7');
	// the pines stand in little groups, green ones behind the white ones
	for (const white of [false, true])
		[0.04, 0.27, 0.63, 0.88].forEach((at, i) => {
			for (let k = 0; k < 3; k++) if ((k + i) % 2 === (white ? 1 : 0)) pines(c, vw, back, [[at + k * 0.03, 0.62 + ((i * 3 + k) % 3) * 0.08, white ? 1 : undefined]], 9);
		});
	snowfield(c, vw, vh, (x) => vh * 0.84 + Math.sin(x * 0.004 + 3) * 22);
}

/** Glacier: noon among walls of blue ice. Each wall is a row of blocks, the ones at the back first: where, how wide, how high, how much its top slants and how far it leans. */
const WALLS = [
	{ side: 1, blocks: [[92, 74, 0.6, 0.1, 6], [-14, 96, 0.72, -0.08, -4], [186, 58, 0.4, -0.12, 10], [52, 66, 0.47, 0.12, -6], [140, 62, 0.31, 0.1, 8], [-10, 74, 0.38, 0.1, 4], [232, 50, 0.2, 0.14, 8], [84, 60, 0.2, -0.12, -4]] },
	{ side: -1, blocks: [[78, 78, 0.56, 0.1, 6], [-14, 90, 0.66, -0.1, -4], [168, 56, 0.36, 0.12, 9], [40, 60, 0.42, -0.1, -5], [124, 58, 0.26, 0.12, 6], [-10, 70, 0.32, 0.12, 4], [212, 44, 0.17, -0.12, 8]] },
] as const;
function glacier(c: C, vw: number, vh: number) {
	sky(c, vw, vh, 0.82, [[0, '#3f97e2'], [0.7, '#a9dcf8'], [1, '#dcf4fd']]);
	const [sx, sy] = [vw * 0.76, vh * 0.13];
	shine(c, sx, sy, Math.max(200, vh * 0.42), '255,255,255', 0.85);
	disc(c, sx, sy, 30, '#ffffff');
	const foot = vh * 0.84;
	for (const [at, w, h] of [[0.28, 0.16, 0.26], [0.72, 0.16, 0.24], [0.4, 0.2, 0.36], [0.6, 0.2, 0.32]]) drawPeak(c, vw * at, foot, vh * w * 1.5, vh * h, '#f2fbff', '#9fcdec');
	const k = Math.max(0.55, Math.min(1.25, vw / 1130));
	for (const { side, blocks: row } of WALLS) {
		c.save();
		// the wall on the right is the one on the left the other way round, but the light still comes from the same side
		if (side < 0) {
			c.translate(vw, 0);
			c.scale(-1, 1);
		}
		for (const [i, [at, w, h, slant, lean]] of row.entries()) {
			const [x, wide, low] = [at * k, w * k, foot + 40];
			const top = foot - h * vh * 0.94;
			const cut = wide * 0.68;
			/** A place on its front: 0 to 1 across, and how far under its top. */
			const on = (a: number, down: number): [number, number] => [x + cut * a + lean * k * (down / (low - top)), top + slant * cut * (a - 0.5) * 2 + down];
			const shape = (...points: [number, number][]) => {
				c.beginPath();
				for (const [px, py] of points) c.lineTo(px, py);
				c.closePath();
			};
			const deep = low - top;
			const far = i < row.length / 2;
			// its front, and its side
			const front = c.createLinearGradient(0, top, 0, foot);
			front.addColorStop(0, far ? '#a8def7' : '#d2f1fd');
			front.addColorStop(1, far ? '#63b4e4' : '#6dbde9');
			shape(on(0, 0), on(1, 0), on(1, deep), on(-0.06, deep));
			c.fillStyle = front;
			c.fill();
			const [bx, by] = [x + wide, on(1, 0)[1] - 16 * k];
			shape(on(1, 0), [bx, by], [bx + 10 * k, low], on(1, deep));
			c.fillStyle = side > 0 ? (far ? '#4a96d0' : '#3d88c6') : far ? '#c4e9fa' : '#e3f7ff';
			c.fill();
			// light in the ice, and an edge where it broke
			c.fillStyle = 'rgba(255,255,255,.28)';
			shape(on(0.12, deep), on(0.4, deep * 0.12), on(0.62, deep * 0.12), on(0.36, deep));
			c.fill();
			c.fillStyle = 'rgba(38,116,180,.22)';
			shape(on(0.7, deep), on(1, deep * 0.3), on(1, deep));
			c.fill();
			// snow on its top
			c.fillStyle = '#ffffff';
			c.beginPath();
			c.moveTo(...on(-0.03, 5 * k));
			c.lineTo(...on(0.3, -14 * k));
			c.lineTo(bx, by);
			c.lineTo(...on(1, 4 * k));
			c.quadraticCurveTo(...on(0.86, 15 * k), ...on(0.66, 4 * k));
			c.quadraticCurveTo(...on(0.42, 20 * k), ...on(0.22, 5 * k));
			c.quadraticCurveTo(...on(0.08, 11 * k), ...on(-0.03, 5 * k));
			c.fill();
		}
		c.restore();
	}
	const ground: Ground = (x) => foot + Math.sin(x * 0.005 + 1) * 8;
	snowfield(c, vw, vh, ground, '#e3f5fd', '#9fd3ee', 'rgba(70,150,205,.16)');
	// cracks in it
	c.strokeStyle = 'rgba(96,172,218,.7)';
	c.lineWidth = 1.6;
	for (const [at, down, s] of [[0.14, 0.3, 1], [0.33, 0.62, -1], [0.72, 0.55, 1], [0.9, 0.28, -1]]) {
		const [x, y] = [at * vw, foot + (vh - foot) * down];
		c.beginPath();
		c.moveTo(x - 46 * s, y + 6);
		c.lineTo(x - 18 * s, y);
		c.lineTo(x, y + 7);
		c.lineTo(x + 30 * s, y + 1);
		c.moveTo(x, y + 7);
		c.lineTo(x + 12 * s, y + 16);
		c.stroke();
	}
}
/** Glints that run over the ice, and one thin row of clouds. */
function glints(c: C, vw: number, vh: number, t: number) {
	clouds(c, vw, vh, t, '255,255,255', '226,243,252', { from: 1, flat: 0.55, high: 0.12 });
	const tt = reduceMotion ? 1 : t;
	c.fillStyle = '#ffffff';
	for (const [at, y, beat] of [[0.05, 0.4, 0], [0.16, 0.27, 1.9], [0.24, 0.62, 3.4], [0.8, 0.56, 0.9], [0.9, 0.42, 2.6], [0.965, 0.52, 4.4]]) {
		const r = 9 * Math.max(0, Math.sin(tt * 1.1 + beat)) ** 6;
		if (r < 0.6) continue;
		const [x, yy] = [at * vw, y * vh];
		c.beginPath();
		for (let i = 0; i < 8; i++) {
			const [a, d] = [(i * Math.PI) / 4, i % 2 ? r * 0.2 : r];
			c.lineTo(x + Math.cos(a) * d, yy + Math.sin(a) * d);
		}
		c.fill();
	}
}

/** Afternoon: a cabin with its fire on, and a snowman in front of it. */
const HOME_HILL = (vh: number): Ground => (x) => vh * 0.735 - Math.sin(x * 0.0042 + 0.5) * 24;
const home = (vw: number, vh: number) => ({ x: vw * 0.17, y: HOME_HILL(vh)(vw * 0.17) + 10, s: Math.max(1.1, Math.min(2.1, vw / 560)) });
function afternoon(c: C, vw: number, vh: number) {
	sky(c, vw, vh, 0.78, [[0, '#6cb3ec'], [0.5, '#bfe2f5'], [1, '#fff1d6']]);
	const hill = HOME_HILL(vh);
	for (const [at, w, h] of [[0.93, 0.2, 0.34], [0.74, 0.16, 0.2], [0.42, 0.14, 0.14]]) drawPeak(c, vw * at, vh * 0.78, vh * w * 1.5, vh * h, '#ffffff', '#b4cbe8');
	snowfield(c, vw, vh, hill, '#eef1fa', '#ffffff', 'rgba(150,140,190,.12)');
	const { x, y, s } = home(vw, vh);
	pines(c, vw, hill, [[0.03, 1.15], [0.075, 0.95, 1], [0.3, 0.95], [0.33, 0.8, 1], [0.66, 0.85, 1], [0.695, 1], [0.95, 1.1, 1]]);
	drawCabin(c, x, y, s);
	// a fence along the hill
	c.lineJoin = 'round';
	for (const [w, color] of [[5.6, '#111a2b'], [2.8, '#b98457']] as const) {
		c.strokeStyle = color;
		c.lineWidth = w;
		for (const up of [6, 13]) {
			c.beginPath();
			for (let i = 0; i <= 6; i++) c.lineTo(vw * 0.76 + i * 24, hill(vw * 0.76 + i * 24) + 12 - up);
			c.stroke();
		}
		for (let i = 0; i <= 6; i++) {
			const px = vw * 0.76 + i * 24;
			c.beginPath();
			c.moveTo(px, hill(px) + 15);
			c.lineTo(px, hill(px) - 7);
			c.stroke();
		}
	}
	const front: Ground = (px) => vh * 0.85 + Math.sin(px * 0.004 + 3.4) * 18;
	snowfield(c, vw, vh, front, '#fdf8f2', '#eddfd3', 'rgba(170,140,150,.12)');
	drawSnowman(c, vw * 0.885, front(vw * 0.885) + 10, 1.5, -1);
}

/** Golden hour: a low sun, and mountains that catch the last of it. */
function goldenHour(c: C, vw: number, vh: number) {
	sky(c, vw, vh, 0.8, [[0, '#ffb861'], [0.5, '#ffd98d'], [1, '#fff6d6']]);
	const [sx, sy] = [vw * 0.82, vh * 0.5];
	shine(c, sx, sy, Math.max(280, vh * 0.75), '255,248,205', 0.95);
	disc(c, sx, sy, 56, '#fffdf0');
	const foot = vh * 0.8;
	for (const [at, w, h, light, dark] of [
		[0.62, 0.24, 0.3, '#ffe9c4', '#e3b3a4'],
		[0.4, 0.3, 0.36, '#ffe9c4', '#e3b3a4'],
		[1.0, 0.24, 0.24, '#ffe9c4', '#e3b3a4'],
		[0.1, 0.34, 0.5, '#fff6e0', '#c492a8'],
		[0.29, 0.24, 0.32, '#fff6e0', '#c492a8'],
	] as const)
		// the light comes from the right, so they are drawn the other way round
		drawPeak(c, vw * at, foot, -vh * w * 1.4, vh * h, light, dark);
	const back: Ground = (x) => vh * 0.735 + Math.sin(x * 0.0044 + 1.4) * 20;
	snowfield(c, vw, vh, back, '#fdeadb', '#fffdf0', 'rgba(150,100,170,.16)');
	const front: Ground = (x) => vh * 0.845 + Math.sin(x * 0.004 + 2.4) * 18;
	const wood = [[0.05, 1.1], [0.085, 0.86], [0.24, 0.72], [0.265, 0.9], [0.7, 0.8], [0.93, 0.86], [0.96, 1.1]] as const;
	// long shadows, away from the sun
	c.fillStyle = 'rgba(150,96,160,.26)';
	for (const [at, s] of wood) {
		const [x, y] = [at * vw, back(at * vw) + 7 * s];
		c.beginPath();
		c.moveTo(x + 9 * s, y);
		c.lineTo(x - 9 * s, y - 2 * s);
		c.lineTo(x - 112 * s, y + 25 * s);
		c.fill();
	}
	tinted(c, vw, vh, 'rgba(255,140,40,.26)', (g) => pines(g, vw, back, wood));
	snowfield(c, vw, vh, front, '#fff8ee', '#ffdfb0', 'rgba(150,100,170,.13)');
}

/** Cozy dusk: the sun goes down behind the wood, and the lanterns are lit. */
const DUSK_BACK = (vh: number): Ground => (x) => vh * 0.74 + Math.sin(x * 0.0044 + 2.6) * 18;
function dusk(c: C, vw: number, vh: number, foot: number) {
	sky(c, vw, vh, 0.78, [[0, '#4b3676'], [0.42, '#a15c92'], [0.74, '#ec958f'], [1, '#ffd6a4']]);
	const [sx, sy] = [vw * 0.18, vh * 0.64];
	shine(c, sx, sy, Math.max(230, vh * 0.55), '255,214,160', 0.75);
	const g = c.createLinearGradient(0, sy - 60, 0, sy + 60);
	g.addColorStop(0, '#fff4cf');
	g.addColorStop(1, '#ffb27c');
	c.fillStyle = g;
	ell(c, sx, sy, 60, 60);
	// thin clouds across it
	c.fillStyle = 'rgba(190,106,146,.75)';
	for (const [dx, dy, w] of [[-34, -20, 74], [26, -4, 96], [-20, 14, 120]]) {
		rrect(c, sx + dx - w / 2, sy + dy, w, 5, 2.5);
		c.fill();
	}
	for (const [at, w, h] of [[0.97, 0.22, 0.3], [0.8, 0.2, 0.22], [0.64, 0.16, 0.13]]) drawPeak(c, vw * at, vh * 0.78, vh * w * 1.5, vh * h, '#e0a0b4', '#8d5f96');
	const back = DUSK_BACK(vh);
	wood(c, vw, back, vh * 0.17, '#6f4a83', 21);
	snowfield(c, vw, vh, back, '#c9b0da', '#f3c6c8', 'rgba(90,50,120,.14)');
	tinted(c, vw, vh, 'rgba(70,32,96,.52)', (p) => pines(p, vw, back, [[0.035, 1.1], [0.07, 0.86], [0.3, 0.8], [0.655, 0.86], [0.69, 1.05], [0.93, 1.15], [0.965, 0.9]]));
	const front: Ground = (x) => Math.min(vh * 0.86, vh - foot - 24) + Math.sin(x * 0.004 + 3) * 14;
	snowfield(c, vw, vh, front, '#eee3f6', '#ffdcd2', 'rgba(120,80,150,.12)');
	for (const [at, s] of [[0.1, 1.7], [0.235, 1.35], [0.775, 1.35], [0.905, 1.7]]) {
		const [x, y] = [at * vw, front(at * vw) + 12];
		shine(c, x, y - 16 * s, 62 * s, '255,196,104', 0.6);
		c.save();
		c.translate(x, y);
		c.scale(s, s);
		blocks.drawLantern(c, 0, 0, 0);
		c.restore();
	}
}

/** Blue hour: a village, its windows already lit, and the first stars. */
const BLUE_BACK = (vh: number): Ground => (x) => vh * 0.725 + Math.sin(x * 0.0046 + 0.6) * 22;
const village = (vw: number, vh: number) => {
	const size = Math.max(0.8, Math.min(1.35, vw / 900));
	return [[0.07, 1.05], [0.16, 0.8], [0.26, 1.1], [0.72, 0.9], [0.82, 1.15], [0.93, 0.85]].map(([at, s]) => ({ x: at * vw, y: BLUE_BACK(vh)(at * vw) + 11, s: s * size }));
};
function blueHour(c: C, vw: number, vh: number) {
	sky(c, vw, vh, 0.76, [[0, '#1c3370'], [0.5, '#4668b2'], [0.82, '#a7afe2'], [1, '#f5cbc0']]);
	// a thin moon and the evening star
	const [mx, my] = [vw * 0.8, vh * 0.17];
	shine(c, mx, my, 90, '220,230,255', 0.35);
	c.fillStyle = '#f7f3dc';
	c.beginPath();
	c.arc(mx, my, 25, 0.62, Math.PI + 0.94, false);
	c.quadraticCurveTo(mx - 4, my + 12, mx + 25 * Math.cos(0.62), my + 25 * Math.sin(0.62));
	c.fill();
	for (const [at, w, h] of [[0.02, 0.24, 0.26], [0.2, 0.22, 0.34], [0.38, 0.2, 0.2], [0.66, 0.2, 0.24], [0.97, 0.24, 0.36]]) drawPeak(c, vw * at, vh * 0.77, vh * w * 1.5, vh * h, '#a5b9ea', '#667fc2');
	const back = BLUE_BACK(vh);
	snowfield(c, vw, vh, back, '#93a9dc', '#c3d1f4', 'rgba(40,60,130,.14)');
	const cabins = village(vw, vh);
	tinted(c, vw, vh, 'rgba(34,52,126,.5)', (g) => {
		pines(g, vw, back, [[0.025, 1], [0.115, 0.86, 1], [0.205, 0.9], [0.32, 1.05], [0.345, 0.8, 1], [0.655, 1], [0.68, 0.76, 1], [0.77, 0.9], [0.875, 0.94, 1], [0.975, 1.1]]);
		for (const { x, y, s } of cabins) drawCabin(g, x, y, s);
	});
	for (const { x, y, s } of cabins) lit(c, x, y, s);
	const front: Ground = (x) => vh * 0.85 + Math.sin(x * 0.004 + 3) * 18;
	snowfield(c, vw, vh, front, '#bccbf0', '#e4ebff', 'rgba(50,70,150,.14)');
	// the light of the windows on the snow
	for (const { x, y, s } of cabins) {
		c.fillStyle = 'rgba(255,214,130,.3)';
		ell(c, x + 12 * s, y + 9 * s, 20 * s, 4.5 * s);
	}
}

const MOON = (vw: number, vh: number) => ({ x: vw * 0.78, y: Math.min(120, vh * 0.144), r: 30 });
/** Moonlit pond: Iceberg Hop's night sky, moon and snow. */
function moonlit(c: C, vw: number, vh: number) {
	const horizon = vh * 0.72;
	sky(c, vw, vh, 0.72, [[0, '#071330'], [1, '#22508e']]);
	// Iceberg Hop's full moon with a soft glow and three craters
	const m = MOON(vw, vh);
	const glow = c.createRadialGradient(m.x, m.y, m.r * 0.9, m.x, m.y, m.r * 1.9);
	glow.addColorStop(0, 'rgba(220,234,255,.1)');
	glow.addColorStop(1, 'rgba(220,234,255,0)');
	c.fillStyle = glow;
	c.fillRect(m.x - m.r * 1.9, m.y - m.r * 1.9, m.r * 3.8, m.r * 3.8);
	disc(c, m.x, m.y, m.r, '#d3deee');
	c.fillStyle = 'rgba(150,168,198,.35)';
	ell(c, m.x - 9, m.y - 6, 7, 6);
	ell(c, m.x + 10, m.y + 8, 5, 4);
	ell(c, m.x + 6, m.y - 13, 3.5, 3);
	snowfield(c, vw, vh, (x) => horizon + Math.sin(x * 0.006) * 22 + Math.sin(x * 0.017) * 8);
}

/** Aurora night: snow and peaks that take the color of the northern lights. */
function aurora(c: C, vw: number, vh: number) {
	sky(c, vw, vh, 0.85, [[0, '#04111d'], [0.7, '#0c2f3e'], [1, '#17525a']]);
	const foot = vh * 0.8;
	for (const [at, w, h] of [[0.33, 0.24, 0.22], [0.66, 0.24, 0.25], [0.06, 0.3, 0.42], [0.21, 0.26, 0.3], [0.94, 0.32, 0.46], [0.8, 0.26, 0.31]]) drawPeak(c, vw * at, foot, vh * w * 1.4, vh * h, '#4fa39c', '#184a58');
	const back: Ground = (x) => vh * 0.76 + Math.sin(x * 0.0046 + 1.2) * 16;
	snowfield(c, vw, vh, back, '#1e5c66', '#5fc0ae', 'rgba(0,20,40,.2)');
	tinted(c, vw, vh, 'rgba(4,34,52,.66)', (g) => pines(g, vw, back, [[0.03, 1.1], [0.065, 0.9, 1], [0.25, 0.8], [0.3, 1, 1], [0.665, 0.84, 1], [0.7, 1.05], [0.94, 1.15], [0.975, 0.9, 1]]));
	snowfield(c, vw, vh, (x) => vh * 0.855 + Math.sin(x * 0.004 + 3) * 16, '#174b56', '#3f988f', 'rgba(0,20,40,.24)');
	// the lights shine on it
	shine(c, vw * 0.3, vh * 0.9, vh * 0.4, '90,240,190', 0.14);
	shine(c, vw * 0.74, vh * 0.9, vh * 0.36, '150,120,240', 0.16);
}
/** One soft strip of light for each color of the aurora, stretched over each piece of a ribbon. */
const strips = new Map<string, HTMLCanvasElement>();
function strip(rgb: string, a: number) {
	let cv = strips.get(rgb);
	if (cv) return cv;
	cv = document.createElement('canvas');
	cv.width = 1;
	cv.height = 64;
	const g = cv.getContext('2d');
	if (g) {
		const light = g.createLinearGradient(0, 0, 0, 64);
		light.addColorStop(0, `rgba(${rgb},0)`);
		light.addColorStop(0.8, `rgba(${rgb},${a})`);
		light.addColorStop(1, `rgba(${rgb},0)`);
		g.fillStyle = light;
		g.fillRect(0, 0, 1, 64);
	}
	strips.set(rgb, cv);
	return cv;
}
/** Blinking stars, then the northern lights rippling and slowly swaying. */
function northernLights(c: C, vw: number, vh: number, t: number) {
	const tt = reduceMotion ? 0 : t;
	stars(c, vw, vh, t, 0.5);
	for (const { y, amp, rgb, a, sp } of [
		{ y: 0.24, amp: 40, rgb: '90,240,190', a: 0.34, sp: 0.25 },
		{ y: 0.33, amp: 55, rgb: '150,120,240', a: 0.24, sp: -0.18 },
	]) {
		const light = strip(rgb, a);
		for (let x = -20; x < vw + 20; x += 6) {
			const yc = vh * y + Math.sin(x * 0.006 + tt * sp) * amp + Math.sin(x * 0.015 - tt * 0.4) * 12;
			const h = 100 + Math.sin(x * 0.02 + tt * 0.6) * 34;
			c.globalAlpha = 0.75 + 0.25 * Math.sin(x * 0.01 + tt * 0.8);
			c.drawImage(light, x, yc - h, 7, h + 20);
		}
	}
	c.globalAlpha = 1;
}

// ---------- the scenes ----------

/** Two kinds of tiles, in turn like on a chess board. */
const inTurn =
	(even: readonly [string, string], odd: readonly [string, string]) =>
	(x: number, y: number) =>
		(x + y) % 2 ? odd : even;
/** A couple of snow sparkles on a tile, never in the same place on two next to each other. */
function sparkles(color: string): Board['more'] {
	return (c, px, py, x, y) => {
		c.fillStyle = color;
		ell(c, px + 10 + ((x * 7 + y * 3) % 18), py + 14 + ((x * 5 + y * 11) % 16), 1.4, 1.4);
		ell(c, px + 30 - ((x * 3 + y * 7) % 12), py + 30 - ((x * 11 + y * 5) % 10), 1, 1);
	};
}
const mix = (a: readonly number[], b: readonly number[], u: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * u)).join(',')})`;
/** The pond is lit at the top left and deep at the bottom right. */
const [LIGHT, DEEP] = [[184, 220, 244], [140, 192, 230]];

export const SCENES: readonly Scene[] = [
	{
		name: 'Sunrise',
		snowy: true,
		bg: sunrise,
		live(c, vw, vh, t) {
			clouds(c, vw, vh, t, '255,240,238', '246,200,212', { flat: 0.7, high: 0.05 });
			birds(c, vw, vh, t, '#7a5a86');
		},
		board: {
			rim: '#ffffff', line: '#f0b9c4', wide: 2.5, corner: 18, shade: { x: 3, y: 7, color: 'rgba(150,80,120,.2)' }, bed: '#f3d3da', lip: '#eac0cb',
			tile: inTurn(['#ffeeec', '#fbdfe2'], ['#fffaf7', '#fdeeee']),
			more: sparkles('#ffffff'),
		},
		block: blocks.drawSnowballs,
		door: { ice: '#fff6f3', shade: '#edbfcd', wood: '#c98058', gap: '#8f4f3a' },
		trail: 'rgba(214,120,150,.5)',
		button: { on: ['#d9607c', null, '#ffffff'], off: ['rgba(235,170,186,.85)', null, 'rgba(255,255,255,.8)'] },
		heart: { full: '#ff5d73', line: '#7a2f52', empty: 'rgba(240,185,196,.8)', emptyLine: 'rgba(122,47,82,.55)' },
	},
	{
		name: 'Morning',
		snowy: true,
		bg: morning,
		live: (c, vw, vh, t) => birds(c, vw, vh, t, '#3f6f68'),
		board: {
			rim: '#ffffff', line: '#9fd2c4', wide: 2.5, corner: 18, shade: { x: 3, y: 7, color: 'rgba(30,90,80,.2)' }, bed: '#c9e6dc', lip: '#b3d8cb',
			tile: inTurn(['#e6f6ec', '#d3ecdf'], ['#f6fcf4', '#e4f4e8']),
			more: sparkles('#ffffff'),
		},
		block: blocks.drawLittlePine,
		door: { ice: '#f4fffa', shade: '#acd9cd', wood: '#b5713f', gap: '#7d4826' },
		trail: 'rgba(70,150,130,.45)',
		button: { on: ['#2f8a72', null, '#ffffff'], off: ['rgba(140,196,180,.9)', null, 'rgba(255,255,255,.75)'] },
		heart: { full: '#ff5d73', line: '#1c5548', empty: 'rgba(160,205,192,.85)', emptyLine: 'rgba(28,85,72,.55)' },
	},
	{
		name: 'Winter day',
		snowy: true,
		bg: winterDay,
		live: (c, vw, vh, t) => clouds(c, vw, vh, t),
		board: {
			rim: '#ffffff', line: '#a9c8e8', wide: 2.5, corner: 18, shade: { x: 3, y: 7, color: 'rgba(40,80,130,.18)' }, bed: '#d3e3f4', lip: '#c3d8ee',
			tile: inTurn(['#e6f0fb', '#d6e6f7'], ['#f2f7fd', '#e4eef9']),
			more: sparkles('#ffffff'),
		},
		block: blocks.drawSnowStone,
		door: { ice: '#f2f8ff', shade: '#b3cfeb', wood: '#b06a3a', gap: '#784324' },
		trail: 'rgba(98,140,200,.5)',
		button: { on: ['#2f6db0', null, '#ffffff'], off: ['#a9c8e8', null, 'rgba(255,255,255,.7)'] },
		heart: { full: '#ff5d73', line: '#1d4478', empty: '#a9c8e8', emptyLine: 'rgba(29,68,120,.55)' },
	},
	{
		name: 'Glacier',
		snowy: true,
		bg: glacier,
		live: glints,
		board: {
			rim: '#e6f8ff', line: '#3f97d6', wide: 3, corner: 14, shade: { x: 3, y: 7, color: 'rgba(10,70,130,.24)' }, bed: '#4a9cd6', lip: '#3585c4',
			tile: inTurn(['#c4ebfb', '#9ad6f3'], ['#d6f3fd', '#aee0f7']),
			// panes of glass: a bright edge, and light that falls across
			more(c, px, py) {
				c.strokeStyle = 'rgba(255,255,255,.75)';
				c.lineWidth = 1.6;
				c.lineCap = 'round';
				c.beginPath();
				c.moveTo(px + 13, py + 30);
				c.lineTo(px + 29, py + 14);
				c.moveTo(px + 22, py + 31);
				c.lineTo(px + 31, py + 22);
				c.stroke();
				c.lineCap = 'butt';
			},
		},
		block: blocks.drawIceBlock,
		door: { ice: '#e6f9ff', shade: '#7fc2ea', wood: '#b06f46', gap: '#734327' },
		trail: 'rgba(24,96,168,.45)',
		button: { on: ['#1c6fb8', '#dff5ff', '#ffffff'], off: ['rgba(110,176,220,.9)', 'rgba(223,245,255,.5)', 'rgba(255,255,255,.7)'] },
		heart: { full: '#ff5d7c', line: '#0f3f73', empty: 'rgba(140,200,234,.8)', emptyLine: 'rgba(15,63,115,.5)' },
	},
	{
		name: 'Afternoon',
		snowy: true,
		bg: afternoon,
		live(c, vw, vh, t) {
			clouds(c, vw, vh, t, '255,255,255', '250,226,206', { high: 0.04 });
			const { x, y, s } = home(vw, vh);
			smoke(c, x, y, s, t, '250,244,240');
		},
		board: {
			rim: '#fffdf8', line: '#d7a06f', wide: 2.5, corner: 18, shade: { x: 3, y: 7, color: 'rgba(120,80,60,.2)' }, bed: '#e8d5c0', lip: '#dcc3a8',
			tile: inTurn(['#fbf1e2', '#f3e2cc'], ['#fffaf0', '#f8ecda']),
			more: sparkles('#ffffff'),
		},
		block: blocks.drawLittleSnowman,
		door: { ice: '#fffaf0', shade: '#e4c9aa', wood: '#a4523c', gap: '#6b3024' },
		trail: 'rgba(180,120,80,.45)',
		button: { on: ['#a9503a', null, '#ffffff'], off: ['rgba(214,166,146,.9)', null, 'rgba(255,255,255,.8)'] },
		heart: { full: '#ff5a5f', line: '#5e2a1e', empty: 'rgba(226,196,172,.85)', emptyLine: 'rgba(94,42,30,.5)' },
	},
	{
		name: 'Golden hour',
		snowy: true,
		bg: goldenHour,
		live(c, vw, vh, t) {
			clouds(c, vw, vh, t, '255,246,220', '252,204,140', { from: 1, flat: 0.6, high: 0.1 });
			birds(c, vw, vh, t, '#a45c34');
		},
		board: {
			rim: '#fffaec', line: '#dd9440', wide: 2.5, corner: 18, shade: { x: 3, y: 7, color: 'rgba(150,80,20,.24)' }, bed: '#eec07c', lip: '#e2ad63',
			tile: inTurn(['#ffeac0', '#fbd998'], ['#fff5da', '#fee6b4']),
			more: sparkles('#fffdf2'),
		},
		block: blocks.drawStump,
		door: { ice: '#fff6df', shade: '#efbf7d', wood: '#a95f31', gap: '#6c381b' },
		trail: 'rgba(190,110,40,.45)',
		button: { on: ['#b5602a', null, '#fffaf0'], off: ['rgba(224,166,104,.9)', null, 'rgba(255,250,240,.8)'] },
		heart: { full: '#ff5b4d', line: '#6d2f12', empty: 'rgba(238,192,124,.9)', emptyLine: 'rgba(109,47,18,.5)' },
	},
	{
		name: 'Cozy dusk',
		snowy: true,
		bg: dusk,
		live(c, vw, vh, t) {
			stars(c, vw, vh, t, 0.34, 0.7);
			clouds(c, vw, vh, t, '226,150,172', '170,100,150', { from: 1, flat: 0.55, high: 0.1 });
		},
		board: {
			rim: '#d9cfe8', line: '#b3a0d0', wide: 2, corner: 20, shade: { x: 4, y: 8, color: 'rgba(50,26,70,.28)' }, bed: '#cabfe0', lip: '#b8a8d4',
			tile: inTurn(['#f2ecfa', '#e4d9f2'], ['#fbf8ff', '#efe7f8']),
			more: sparkles('#ffffff'),
		},
		block: blocks.drawLantern,
		door: { ice: '#f6effd', shade: '#bca7d8', wood: '#9c5a4c', gap: '#613040' },
		trail: 'rgba(120,84,170,.45)',
		button: { on: ['#ffd9b0', null, '#3a2547'], off: ['rgba(150,110,160,.85)', null, 'rgba(58,37,71,.55)'] },
		heart: { full: '#ff7a8a', line: '#3a2547', empty: 'rgba(58,37,71,.45)', emptyLine: 'rgba(255,217,176,.6)' },
	},
	{
		name: 'Blue hour',
		snowy: true,
		bg: blueHour,
		live(c, vw, vh, t) {
			stars(c, vw, vh, t, 0.5, 0.95, [vw * 0.8, vh * 0.17, 44]);
			village(vw, vh).forEach(({ x, y, s }, i) => i % 2 || smoke(c, x, y, s, t + i * 2, '190,202,238'));
		},
		board: {
			rim: '#e8eeff', line: '#6f8ad0', wide: 2.5, corner: 18, shade: { x: 3, y: 7, color: 'rgba(16,28,80,.3)' }, bed: '#7f97d6', lip: '#6b83c6',
			tile: inTurn(['#b9caf4', '#a0b5ea'], ['#cddaf9', '#b4c6f2']),
			more: sparkles('rgba(255,255,255,.85)'),
		},
		block: blocks.drawBerryBush,
		door: { ice: '#e6edff', shade: '#8fa5de', wood: '#94594a', gap: '#573244' },
		trail: 'rgba(52,76,160,.45)',
		button: { on: ['#ffdf8e', null, '#1c2c60'], off: ['rgba(98,120,186,.9)', null, 'rgba(28,44,96,.6)'] },
		heart: { full: '#ff6f86', line: '#141f4c', empty: 'rgba(20,31,76,.45)', emptyLine: 'rgba(205,218,249,.6)' },
	},
	{
		name: 'Moonlit pond',
		snowy: true,
		bg: moonlit,
		live(c, vw, vh, t) {
			const { x, y } = MOON(vw, vh);
			stars(c, vw, vh, t, 0.54, 1, [x, y, 60]);
		},
		board: {
			rim: '#f4f8ff', line: '#c9dbf0', wide: 3, corner: 22, bed: '#7fb3dc', lip: '#6fa3cf',
			tile(x, y) {
				const u = ((x / (GC - 1) + y / (GR - 1)) / 2) * 0.7;
				return [mix(LIGHT, DEEP, u), mix(LIGHT, DEEP, u + 0.3)];
			},
			// a few streaks of frost
			more(c, px, py, x, y) {
				if (![[1, 1], [4, 2], [2, 4], [5, 5], [0, 7], [3, 8]].some(([a, b]) => a === x && b === y)) return;
				c.strokeStyle = 'rgba(255,255,255,.55)';
				c.lineWidth = 2;
				c.lineCap = 'round';
				c.beginPath();
				c.moveTo(px + 12, py + 30);
				c.lineTo(px + 28, py + 21);
				c.stroke();
				c.lineCap = 'butt';
			},
		},
		block: blocks.drawMoonStone,
		door: { ice: '#eef4fc', shade: '#94aed2', wood: '#8c5c48', gap: '#4f3238' },
		trail: 'rgba(48,96,160,.5)',
		button: { on: ['#1d4478', '#0a1a36', '#eef5ff'], off: ['#a9c2de', null, 'rgba(18,40,74,.5)'] },
		heart: { full: '#ff6b81', line: '#0a1a36', empty: 'rgba(10,26,54,.55)', emptyLine: 'rgba(211,222,238,.55)' },
	},
	{
		name: 'Aurora night',
		snowy: false,
		bg: aurora,
		live: northernLights,
		board: {
			rim: '#0e2a33', line: '#4fb89c', wide: 2, corner: 16, bed: '#0e2a33', lip: '#5d9d96',
			tile: inTurn(['#c8f0e6', '#a8dcd2'], ['#d6f7ee', '#b4e6dc']),
		},
		block: blocks.drawCrystals,
		door: { ice: '#dcfff5', shade: '#62bda9', wood: '#85604f', gap: '#463438' },
		trail: 'rgba(20,110,110,.5)',
		button: { on: ['rgba(14,42,51,.9)', 'rgba(110,240,200,.8)', '#bff8e6'], off: ['rgba(14,42,51,.5)', 'rgba(110,240,200,.2)', 'rgba(190,248,230,.35)'] },
		heart: { full: '#ff7eb6', line: 'rgba(14,42,51,.95)', empty: 'rgba(14,42,51,.6)', emptyLine: 'rgba(110,240,200,.5)', glow: 'rgba(255,126,182,.7)' },
	},
];

/** The scene changes every ten puzzles. After the last one the run stays in it. */
export const sceneAt = (level: number) => SCENES[Math.min(SCENES.length - 1, Math.floor(level / 10))];

/** How far under the middle of its tile a thing on the board has its foot. */
export const FOOT = 15;

/**
 * One rounded tile: a soft shade from top to bottom, a shine along the top edge and a darker lip along the bottom, so the
 * board reads as separate tiles.
 */
function drawTile(c: C, px: number, py: number, [top, bottom]: readonly [string, string], lip: string) {
	const [x, y, s] = [px + 2, py + 2, CELL - 4];
	c.fillStyle = lip;
	rrect(c, x, y + 2, s, s, 8);
	c.fill();
	const g = c.createLinearGradient(0, y, 0, y + s);
	g.addColorStop(0, top);
	g.addColorStop(1, bottom);
	c.fillStyle = g;
	rrect(c, x, y, s, s - 2, 8);
	c.fill();
	c.fillStyle = 'rgba(255,255,255,.6)';
	rrect(c, x + 6, y + 3, s - 12, 3, 1.5);
	c.fill();
}

/** The frame, the tiles and all that stands on them: one picture for a puzzle, a little larger than the board for its shade. */
export function paintBoard({ board, block }: Scene, scale: number, grid: Cell[][]) {
	const { rim, line, wide, corner, shade, bed, tile, lip, more } = board;
	const cv = document.createElement('canvas');
	cv.width = Math.ceil((BW + (shade?.x ?? 0)) * scale);
	cv.height = Math.ceil((BH + (shade?.y ?? 0)) * scale);
	const c = cv.getContext('2d')!;
	c.scale(scale, scale);
	c.translate(-BX, -BY);
	if (shade) {
		c.fillStyle = shade.color;
		rrect(c, BX + shade.x, BY + shade.y, BW, BH, corner);
		c.fill();
	}
	c.fillStyle = rim;
	rrect(c, BX, BY, BW, BH, corner);
	c.fill();
	c.strokeStyle = line;
	c.lineWidth = wide;
	rrect(c, BX + wide / 2, BY + wide / 2, BW - wide, BH - wide, corner - 1);
	c.stroke();
	c.save();
	rrect(c, GX, GY, GC * CELL, GR * CELL, 12);
	c.clip();
	c.fillStyle = bed;
	c.fillRect(GX, GY, GC * CELL, GR * CELL);
	for (let y = 0; y < GR; y++)
		for (let x = 0; x < GC; x++) {
			const [px, py] = [GX + x * CELL, GY + y * CELL];
			drawTile(c, px, py, tile(x, y), lip);
			more?.(c, px, py, x, y);
		}
	c.restore();
	for (let y = 0; y < GR; y++)
		for (let x = 0; x < GC; x++) if (grid[y][x] === 'rock') block(c, GX + (x + 0.5) * CELL, GY + (y + 0.5) * CELL + FOOT, (x * 7 + y * 5) % 4);
	return cv;
}

export function paintButton(c: C, { button }: Scene, b: Box, text: string, on: boolean) {
	const [fill, line, words] = on ? button.on : button.off;
	c.fillStyle = fill;
	rrect(c, b.x, b.y, b.w, b.h, b.h / 2);
	c.fill();
	if (line) {
		c.strokeStyle = line;
		c.lineWidth = 1.5;
		c.stroke();
	}
	label(c, text, b.x + b.w / 2, b.y + b.h / 2, 15, words, 'center', null);
}
