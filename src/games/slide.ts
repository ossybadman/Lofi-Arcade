import { COLORS, drawTexts, ell, label, rand, reduceMotion, rrect, updateTexts, type FloatText } from './draw';
import { drawLofiArt, drawLofiTree, drawWhiteTree } from './lofi-art';
import { drawSuiCoin } from './sui-coin';
import { H, W, type Game, type GameHost, type GameState } from './types';

type Dir = 'up' | 'down' | 'left' | 'right';
type Cell = 'ice' | 'rock' | 'exit';

/**
 * Slippery Slope: Lofi slides until something stops him. Collect every coin, then slide into the cave.
 * The cave is shut (solid, like a rock) until the last coin is picked up.
 * No clock: each puzzle adds moves to a shared budget. Three hearts each buy a Restart with the
 * puzzle's moves back, and running out of moves spends one by itself; with none left the run ends.
 */
interface Puzzle {
	grid: Cell[][];
	sx: number;
	sy: number;
	/** cell keys (y * GC + x) of the coins */
	coins: number[];
	par: number;
}

interface Pt {
	px: number;
	py: number;
}

const GC = 7;
const GR = 9;
const CELL = 44;
const GX = (W - GC * CELL) / 2;
const GY = 104;
// board frame bounds, used for the cached board image
const BX = GX - 8;
const BY = GY - 8;
const BW = GC * CELL + 16;
const BH = GR * CELL + 16;
const DIRS: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/**
 * Points: solving a puzzle, matching par, and each coin, all times the puzzle's multiplier,
 * plus a bonus for a streak of par solves in a row. Badge tiers are 100 / 250 / 500.
 */
const SOLVE_PTS = 3;
const PAR_PTS = 2;
const COIN_PTS = 1;
/** x1 for puzzles 1 to 10, x2 for 11 to 20, and so on up to x4. Keep in step with shared/games.ts. */
export const pointsMult = (level: number) => Math.min(4, 1 + Math.floor(level / 10));
/** Extra points for the nth par solve in a row: none for the first, then 1, 2, ... up to 5. */
export const streakBonus = (streak: number) => Math.min(5, Math.max(0, streak - 1));
/** A hint shows the next best slide and costs this many moves. */
const HINT_COST = 2;
/** How far the layout is lifted so the score, board and buttons sit centred on screen. */
const LIFT = 25;
/** Undo takes back the last slide for this many moves (the slide itself stays spent). */
const UNDO_COST = 1;
/** Hearts a run starts with. Each Restart spends one and gives the puzzle's moves back. */
const HEARTS = 3;

type Box = { x: number; y: number; w: number; h: number };

/** One look for the puzzle: the background behind it, the board (frame, tiles, rocks) and the buttons. */
interface Scene {
	/** True when the bottom of the scene is bright snow. */
	snowy: boolean;
	/** foot is how far up the footer's words reach. */
	bg(c: CanvasRenderingContext2D, vw: number, vh: number, foot: number): void;
	board(scale: number, grid: Cell[][]): HTMLCanvasElement;
	button(c: CanvasRenderingContext2D, b: Box, text: string, on: boolean): void;
	/** The hearts in the HUD: fill and outline while a heart is left, and once it is spent. */
	heart: { full: string; line: string; empty: string; emptyLine: string; glow?: string };
	/** Anything that moves, drawn every frame over the cached background. */
	live?(c: CanvasRenderingContext2D, vw: number, vh: number, t: number): void;
}

function drawPill(c: CanvasRenderingContext2D, b: Box, fill: string | CanvasGradient, stroke: string | null) {
	c.fillStyle = fill;
	rrect(c, b.x, b.y, b.w, b.h, b.h / 2);
	c.fill();
	if (stroke) {
		c.strokeStyle = stroke;
		c.lineWidth = 1.5;
		rrect(c, b.x, b.y, b.w, b.h, b.h / 2);
		c.stroke();
	}
}
/**
 * One rounded tile in a cell: a soft top to bottom shade, a shine along the top edge and a darker lip
 * along the bottom, so the board reads as separate tiles rather than a flat grid.
 */
function drawTile(c: CanvasRenderingContext2D, px: number, py: number, top: string, bottom: string, lip: string) {
	const x = px + 2, y = py + 2, s = CELL - 4;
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

/** The winter day's stone: an angular chunk of snowy ice with a light top, a shaded right face and a navy outline. */
function drawSnowStone(c: CanvasRenderingContext2D, cx: number, cy: number) {
	c.fillStyle = 'rgba(40,70,110,.28)';
	ell(c, cx + 2, cy + 14, 17, 4);
	const pts: [number, number][] = [[-17, 7], [-15, -7], [-6, -15], [9, -14], [17, -4], [15, 10], [-10, 14]];
	const body = new Path2D();
	pts.forEach(([x, y], i) => (i ? body.lineTo(cx + x, cy + y) : body.moveTo(cx + x, cy + y)));
	body.closePath();
	c.fillStyle = '#e6f0fb';
	c.fill(body);
	c.save();
	c.clip(body);
	// the shaded right face
	c.fillStyle = '#a9c2de';
	c.beginPath();
	c.moveTo(cx + 3, cy - 16); c.lineTo(cx + 20, cy - 16); c.lineTo(cx + 20, cy + 16); c.lineTo(cx - 2, cy + 16);
	c.closePath();
	c.fill();
	// the lower face
	c.fillStyle = '#c9dbf0';
	c.beginPath();
	c.moveTo(cx - 18, cy + 2); c.lineTo(cx + 20, cy + 6); c.lineTo(cx + 20, cy + 16); c.lineTo(cx - 18, cy + 16);
	c.closePath();
	c.fill();
	c.restore();
	c.strokeStyle = '#0a1a36';
	c.lineWidth = 2;
	c.lineJoin = 'round';
	c.stroke(body);
	// a glint along the top left edge
	c.strokeStyle = 'rgba(255,255,255,.8)';
	c.beginPath();
	c.moveTo(cx - 11, cy - 6); c.lineTo(cx - 4, cy - 11);
	c.stroke();
}

/**
 * The moonlit pond's stone: a dark, faceted night rock. Its right faces catch the moon (which hangs
 * to the right), with a pale rim of light along that edge, and it wears a smooth cap of snow.
 */
function drawMoonStone(c: CanvasRenderingContext2D, cx: number, cy: number) {
	c.fillStyle = 'rgba(10,26,54,.3)';
	ell(c, cx + 2, cy + 13, 18, 4.5);
	const pts: [number, number][] = [[-17, 12], [-19, 1], [-12, -11], [-1, -16], [11, -12], [18, -2], [17, 12]];
	const body = new Path2D();
	pts.forEach(([x, y], i) => (i ? body.lineTo(cx + x, cy + y) : body.moveTo(cx + x, cy + y)));
	body.closePath();
	const g = c.createLinearGradient(cx, cy - 16, cx, cy + 12);
	g.addColorStop(0, '#56658a');
	g.addColorStop(1, '#27324d');
	c.fillStyle = g;
	c.fill(body);
	c.save();
	c.clip(body);
	// the moonlit right faces
	c.fillStyle = 'rgba(211,222,238,.2)';
	c.beginPath();
	c.moveTo(cx - 1, cy - 16); c.lineTo(cx + 11, cy - 12); c.lineTo(cx + 18, cy - 2); c.lineTo(cx + 17, cy + 12); c.lineTo(cx + 3, cy + 12);
	c.closePath();
	c.fill();
	// a facet edge down the middle
	c.strokeStyle = 'rgba(10,26,54,.45)';
	c.lineWidth = 1.5;
	c.beginPath(); c.moveTo(cx - 1, cy - 6); c.lineTo(cx + 3, cy + 12); c.stroke();
	// a smooth snow cap with one drip
	c.fillStyle = '#eef4fc';
	c.beginPath();
	c.moveTo(cx - 24, cy - 20);
	c.lineTo(cx + 24, cy - 20);
	c.lineTo(cx + 24, cy - 7);
	c.quadraticCurveTo(cx + 12, cy - 4, cx + 4, cy - 7);
	c.quadraticCurveTo(cx + 1, cy - 1, cx - 3, cy - 7);
	c.quadraticCurveTo(cx - 12, cy - 9, cx - 24, cy - 5);
	c.closePath();
	c.fill();
	c.restore();
	c.strokeStyle = '#0a1a36';
	c.lineWidth = 2;
	c.lineJoin = 'round';
	c.stroke(body);
	// moonlight along the right edge
	c.strokeStyle = 'rgba(220,234,255,.85)';
	c.lineWidth = 1.5;
	c.beginPath();
	c.moveTo(cx + 14, cy - 6); c.lineTo(cx + 16.5, cy - 1.5); c.lineTo(cx + 15.5, cy + 9);
	c.stroke();
}

function drawRock(c: CanvasRenderingContext2D, cx: number, cy: number, body: string, cap: string, shade: string) {
	c.fillStyle = shade;
	ell(c, cx + 2, cy + 12, 17, 5);
	c.fillStyle = body;
	ell(c, cx, cy, 18, 15);
	c.strokeStyle = COLORS.outline;
	c.lineWidth = 2;
	c.beginPath();
	c.ellipse(cx, cy, 18, 15, 0, 0, Math.PI * 2);
	c.stroke();
	c.fillStyle = cap;
	ell(c, cx - 2, cy - 11, 12, 5);
}

/** The scenes change every 10 puzzles, in this order; after the last one the run stays on it. */
/** Iceberg Hop's stars: position as a fraction of the sky, size, and their own twinkle phase and pace. */
let sceneSeed = 3;
/** A fixed random sequence, so the scenery looks the same on every visit. */
const sceneRand = () => (sceneSeed = (sceneSeed * 16807) % 2147483647) / 2147483647;
const HOP_STARS = Array.from({ length: 80 }, () => ({ x: sceneRand(), y: sceneRand(), r: 0.5 + sceneRand(), tw: sceneRand() * 6, sp: 0.6 + sceneRand() * 0.9 }));
/** Soft snow patches like Iceberg Hop's ridge: across as a fraction of the view, depth into the snow, size. */
/** Soft snow patches in two staggered rows, evenly spaced so they never touch. */
const SNOW_PATCHES = Array.from({ length: 9 }, (_, i) => ({
	at: (i + 0.5) / 9 + (sceneRand() - 0.5) * 0.03,
	depth: i % 2 ? 0.62 : 0.3,
	size: 11 + sceneRand() * 5,
}));
/** Iceberg Hop's snow grain: a tile of tiny light and dark specks, repeated over the snow. */
function snowGrain(c: CanvasRenderingContext2D) {
	const tile = document.createElement('canvas');
	tile.width = tile.height = 120;
	const g = tile.getContext('2d');
	if (!g) return null;
	let s = 7;
	const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
	for (let i = 0; i < 1400; i++) {
		const light = r() < 0.55;
		g.fillStyle = light ? `rgba(236,244,255,${(0.06 + r() * 0.1).toFixed(3)})` : `rgba(120,130,148,${(0.06 + r() * 0.08).toFixed(3)})`;
		const sz = r() < 0.85 ? 1 : 2;
		g.fillRect(Math.floor(r() * 120), Math.floor(r() * 120), sz, sz);
	}
	return c.createPattern(tile, 'repeat');
}
/**
 * A snowfield in Iceberg Hop's style: bright snow, fine grain, soft patches and the light blue band
 * along its top. top(x) gives the surface height; fill is the snow colour.
 */
function drawSnow(c: CanvasRenderingContext2D, vw: number, vh: number, top: (x: number) => number, fill = '#e8f1fc') {
	const shape = new Path2D();
	shape.moveTo(0, vh);
	for (let x = 0; x <= vw + 8; x += 8) shape.lineTo(x, top(x));
	shape.lineTo(vw + 8, vh);
	shape.closePath();
	c.fillStyle = fill;
	c.fill(shape);
	const grain = snowGrain(c);
	if (grain) {
		c.fillStyle = grain;
		c.fill(shape);
	}
	c.save();
	c.clip(shape);
	c.fillStyle = 'rgba(140,160,195,.1)';
	for (const p of SNOW_PATCHES) {
		const x = p.at * vw;
		const y = top(x) + (vh - top(x)) * p.depth;
		c.beginPath();
		c.ellipse(x, y, p.size * 2.2, p.size * 0.4, 0, 0, Math.PI * 2);
		c.fill();
	}
	c.strokeStyle = '#c9dbf0';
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
/** Snowball Stack's soft clouds: rows of round puffs that drift left to right and slowly change shape. */
const DAY_CLOUDS = [
	[0.1, 0.26, 130],
	[0.55, 0.3, 110],
	[0.85, 0.24, 150],
	[0.32, 0.44, 100],
	[0.72, 0.48, 120],
].map(([x, y, w], i) => {
	let s = 11 + i;
	const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
	const speed = 10 + r() * 8;
	const puffs = Array.from({ length: 8 }, (_, j) => ({
		dx: (j / 7 - 0.5) * 1.5 + (r() - 0.5) * 0.2,
		dy: -Math.sin((j / 7) * Math.PI) * 0.25 + (r() - 0.5) * 0.1,
		size: 0.4 + Math.sin((j / 7) * Math.PI) * 0.35 + r() * 0.1,
		phase: r() * 6,
	}));
	return { x, y, w, speed, puffs };
});
function puffSprite(color: string) {
	const sprite = document.createElement('canvas');
	sprite.width = sprite.height = 128;
	const c = sprite.getContext('2d');
	if (!c) return sprite;
	const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
	g.addColorStop(0, color);
	g.addColorStop(0.72, color);
	g.addColorStop(0.86, color.replace('rgb', 'rgba').replace(')', ',.55)'));
	g.addColorStop(1, color.replace('rgb', 'rgba').replace(')', ',0)'));
	c.fillStyle = g;
	c.fillRect(0, 0, 128, 128);
	return sprite;
}
let puffs: { white: HTMLCanvasElement; shadow: HTMLCanvasElement } | null = null;
/** Moonlit pond: Iceberg Hop's night sky, moon and snow. */
function moonlitSky(c: CanvasRenderingContext2D, vw: number, vh: number) {
	const horizon = vh * 0.72;
	// Iceberg Hop's night sky
	const g = c.createLinearGradient(0, 0, 0, horizon);
	g.addColorStop(0, '#071330');
	g.addColorStop(1, '#22508e');
	c.fillStyle = g;
	c.fillRect(0, 0, vw, vh);
	// Iceberg Hop's full moon with a soft glow and three craters
	const m = { x: vw * 0.78, y: Math.min(120, horizon * 0.2), r: 30 };
	const glow = c.createRadialGradient(m.x, m.y, m.r * 0.9, m.x, m.y, m.r * 1.9);
	glow.addColorStop(0, 'rgba(220,234,255,.1)');
	glow.addColorStop(1, 'rgba(220,234,255,0)');
	c.fillStyle = glow;
	c.fillRect(m.x - m.r * 1.9, m.y - m.r * 1.9, m.r * 3.8, m.r * 3.8);
	c.fillStyle = '#d3deee';
	ell(c, m.x, m.y, m.r, m.r);
	c.fillStyle = 'rgba(150,168,198,.35)';
	ell(c, m.x - 9, m.y - 6, 7, 6);
	ell(c, m.x + 10, m.y + 8, 5, 4);
	ell(c, m.x + 6, m.y - 13, 3.5, 3);
	drawSnow(c, vw, vh, (x) => horizon + Math.sin(x * 0.006) * 22 + Math.sin(x * 0.017) * 8);
}
/** Moonlit pond, every frame: Iceberg Hop's twinkling stars. */
function moonlitStars(c: CanvasRenderingContext2D, vw: number, vh: number, t: number) {
	// Iceberg Hop's stars, each fading almost out and back in at its own pace
	const tt = reduceMotion ? 0 : t;
	const horizon = vh * 0.72;
	const mx = vw * 0.78, my = Math.min(120, horizon * 0.2);
	c.fillStyle = '#ffffff';
	for (const s of HOP_STARS) {
		const x = s.x * vw, y = s.y * horizon * 0.75;
		if (Math.hypot(x - mx, y - my) < 60) continue;
		const w = 0.5 + 0.5 * Math.sin(tt * s.sp + s.tw);
		c.globalAlpha = (0.5 + s.r * 0.3) * (0.08 + 0.92 * w);
		ell(c, x, y, s.r, s.r);
	}
	c.globalAlpha = 1;
}
/** Winter day: blue sky, two snowy hills with Avalanche Run's pines. */
function winterHills(c: CanvasRenderingContext2D, vw: number, vh: number) {
	const g = c.createLinearGradient(0, 0, 0, vh);
	g.addColorStop(0, '#5f9fd8');
	g.addColorStop(1, '#bfe0f6');
	c.fillStyle = g;
	c.fillRect(0, 0, vw, vh);
	const back = (x: number) => vh * 0.7 + Math.sin(x * 0.004 + 1) * 26;
	drawSnow(c, vw, vh, back, '#dde9f7');
	// Avalanche Run's pines along the far hill in little groups, green ones behind the white ones
	const groups = [0.04, 0.27, 0.63, 0.88];
	for (const white of [false, true]) {
		groups.forEach((gx, gi) => {
			for (let k = 0; k < 3; k++) {
				if ((k + gi) % 2 === (white ? 0 : 1)) continue;
				const x = (gx + k * 0.03) * vw;
				const s = 0.62 + ((gi * 3 + k) % 3) * 0.08;
				(white ? drawWhiteTree : drawLofiTree)(c, x, back(x) + 6, s);
			}
		});
	}
	drawSnow(c, vw, vh, (x) => vh * 0.84 + Math.sin(x * 0.004 + 3) * 22);
}
/** Winter day, every frame: Snowball Stack's drifting clouds. */
function winterClouds(c: CanvasRenderingContext2D, vw: number, vh: number, t: number) {
	// Snowball Stack's clouds drifting on the breeze, slowly changing shape
	const tt = reduceMotion ? 0 : t;
	puffs ??= { white: puffSprite('rgb(255,255,255)'), shadow: puffSprite('rgb(214,229,246)') };
	const margin = 200;
	const span = vw + 2 * margin;
	for (const cl of DAY_CLOUDS) {
		const x = (((cl.x * vw + tt * cl.speed + margin) % span) + span) % span - margin;
		const y = cl.y * vh;
		const place = (p: (typeof cl.puffs)[number]) => {
			const s = cl.w * p.size * 0.45 * (1 + 0.1 * Math.sin(tt * 0.35 + p.phase));
			return [x + p.dx * cl.w + Math.sin(tt * 0.25 + p.phase) * 5 - s, y + p.dy * cl.w * 0.5 - s * 0.5, s * 2, s];
		};
		for (const p of cl.puffs) {
			const [a, b, pw, ph] = place(p);
			c.drawImage(puffs.shadow, a, b + ph * 0.18, pw, ph);
		}
		for (const p of cl.puffs) {
			const [a, b, pw, ph] = place(p);
			c.drawImage(puffs.white, a, b, pw, ph);
		}
	}
}
/** One soft vertical gradient per aurora colour, stretched over each strip of a ribbon. */
const auroraSprites: Record<string, HTMLCanvasElement> = {};
function auroraSprite(col: string, a: number) {
	const key = col + a;
	if (auroraSprites[key]) return auroraSprites[key];
	const cv = document.createElement('canvas');
	cv.width = 1;
	cv.height = 64;
	const g = cv.getContext('2d');
	if (g) {
		const rg = g.createLinearGradient(0, 0, 0, 64);
		rg.addColorStop(0, `rgba(${col},0)`);
		rg.addColorStop(0.8, `rgba(${col},${a})`);
		rg.addColorStop(1, `rgba(${col},0)`);
		g.fillStyle = rg;
		g.fillRect(0, 0, 1, 64);
	}
	return (auroraSprites[key] = cv);
}
/** Aurora night, every frame: blinking stars, then the northern lights rippling and slowly swaying. */
function auroraLights(c: CanvasRenderingContext2D, vw: number, vh: number, t: number) {
	const tt = reduceMotion ? 0 : t;
	c.fillStyle = '#ffffff';
	for (const s of HOP_STARS) {
		const w = 0.5 + 0.5 * Math.sin(tt * s.sp + s.tw);
		c.globalAlpha = (0.5 + s.r * 0.3) * (0.08 + 0.92 * w);
		ell(c, s.x * vw, s.y * vh * 0.6, s.r, s.r);
	}
	c.globalAlpha = 1;
	const bands = [
		{ y: 0.22, amp: 40, col: '90,240,190', a: 0.22, sp: 0.25 },
		{ y: 0.32, amp: 55, col: '150,120,240', a: 0.16, sp: -0.18 },
	];
	for (const b of bands) {
		const sprite = auroraSprite(b.col, b.a);
		for (let x = -20; x < vw + 20; x += 6) {
			const yc = vh * b.y + Math.sin(x * 0.006 + tt * b.sp) * b.amp + Math.sin(x * 0.015 - tt * 0.4) * 12;
			const h = 90 + Math.sin(x * 0.02 + tt * 0.6) * 30;
			c.globalAlpha = 0.75 + 0.25 * Math.sin(x * 0.01 + tt * 0.8);
			c.drawImage(sprite, x, yc - h, 7, h + 20);
		}
	}
	c.globalAlpha = 1;
}
const SCENES: Scene[] = [
	// winter day: blue sky with clouds, snowy hills and pines, soft white snow tiles
	{
		snowy: true,
		bg: winterHills,
		live: winterClouds,
		board(scale: number, grid: Cell[][]) {
			const cv = document.createElement('canvas');
			cv.width = Math.ceil((BW + 3) * scale);
			cv.height = Math.ceil((BH + 7) * scale);
			const c = cv.getContext('2d')!;
			c.scale(scale, scale);
			c.translate(-BX, -BY);
			c.fillStyle = 'rgba(40,80,130,.18)';
			rrect(c, BX + 3, BY + 7, BW, BH, 18);
			c.fill();
			c.fillStyle = '#ffffff';
			rrect(c, BX, BY, BW, BH, 18);
			c.fill();
			c.strokeStyle = '#a9c8e8';
			c.lineWidth = 2.5;
			rrect(c, BX + 1.5, BY + 1.5, BW - 3, BH - 3, 17);
			c.stroke();
			c.fillStyle = '#d3e3f4';
			rrect(c, GX, GY, GC * CELL, GR * CELL, 10);
			c.fill();
			for (let y = 0; y < GR; y++) for (let x = 0; x < GC; x++) {
				const px = GX + x * CELL, py = GY + y * CELL;
				const even = (x + y) % 2 === 0;
				drawTile(c, px, py, even ? '#e6f0fb' : '#f2f7fd', even ? '#d6e6f7' : '#e4eef9', '#c3d8ee');
				// a couple of snow sparkles
				c.fillStyle = '#ffffff';
				ell(c, px + 10 + ((x * 7 + y * 3) % 18), py + 14 + ((x * 5 + y * 11) % 16), 1.4, 1.4);
				ell(c, px + 30 - ((x * 3 + y * 7) % 12), py + 30 - ((x * 11 + y * 5) % 10), 1, 1);
				if (grid[y][x] === 'rock') drawSnowStone(c, px + CELL / 2, py + CELL / 2 + 2);
			}
			return cv;
		},
		button(c: CanvasRenderingContext2D, b: Box, text: string, on: boolean) {
			drawPill(c, b, on ? '#2f6db0' : '#a9c8e8', null);
			label(c, text, b.x + b.w / 2, b.y + b.h / 2, 15, on ? '#ffffff' : 'rgba(255,255,255,.7)', 'center', null);
		},
		heart: { full: '#ff5d73', line: '#1d4478', empty: '#a9c8e8', emptyLine: 'rgba(29,68,120,.55)' },
	},
	// cozy dusk: purple to pink sky, low sun and pines, soft rounded snow tiles
	{
		snowy: true,
		bg(c: CanvasRenderingContext2D, vw: number, vh: number, foot: number) {
			const g = c.createLinearGradient(0, 0, 0, vh);
			g.addColorStop(0, '#2b1d4a');
			g.addColorStop(0.6, '#7a4a78');
			g.addColorStop(1, '#d98a8a');
			c.fillStyle = g;
			c.fillRect(0, 0, vw, vh);
			const sx = vw * 0.18, sy = vh * 0.62;
			const glow = c.createRadialGradient(sx, sy, 30, sx, sy, 200);
			glow.addColorStop(0, 'rgba(255,214,170,.35)');
			glow.addColorStop(1, 'rgba(255,214,170,0)');
			c.fillStyle = glow;
			c.fillRect(0, 0, vw, vh);
			c.fillStyle = '#ffd9b0';
			c.beginPath();
			c.arc(sx, sy, 55, 0, Math.PI * 2);
			c.fill();
			// pine silhouettes behind a strip of snow, which lies under the whole footer
			const snow = vh - Math.max(26, foot + 6);
			const root = snow + 26;
			c.fillStyle = '#3a2547';
			for (let i = 0; i < 30; i++) {
				const x = i * 44 - 10 + (i % 3) * 7;
				const h = 34 + ((i * 37) % 30);
				c.beginPath();
				c.moveTo(x, root);
				c.lineTo(x + 18, root - h);
				c.lineTo(x + 36, root);
				c.fill();
			}
			c.fillStyle = '#f3e9f0';
			c.fillRect(0, snow, vw, vh - snow);
		},
		board(scale: number, grid: Cell[][]) {
			const cv = document.createElement('canvas');
			cv.width = Math.ceil((BW + 4) * scale);
			cv.height = Math.ceil((BH + 8) * scale);
			const c = cv.getContext('2d')!;
			c.scale(scale, scale);
			c.translate(-BX, -BY);
			c.fillStyle = 'rgba(30,18,48,.25)';
			rrect(c, BX + 4, BY + 8, BW, BH, 20);
			c.fill();
			c.fillStyle = '#d9cfe8';
			rrect(c, BX, BY, BW, BH, 20);
			c.fill();
			for (let y = 0; y < GR; y++) for (let x = 0; x < GC; x++) {
				const px = GX + x * CELL + 2.5, py = GY + y * CELL + 2.5, s = CELL - 5;
				c.fillStyle = '#c3b6d9';
				rrect(c, px, py + 2, s, s, 9);
				c.fill();
				c.fillStyle = (x + y) % 2 ? '#fbf8ff' : '#f2ecfa';
				rrect(c, px, py, s, s, 9);
				c.fill();
				if (grid[y][x] === 'rock') drawRock(c, px + s / 2, py + s / 2 + 2, '#8c7f9e', '#ffffff', 'rgba(50,30,70,.25)');
			}
			return cv;
		},
		button(c: CanvasRenderingContext2D, b: Box, text: string, on: boolean) {
			drawPill(c, b, on ? '#ffd9b0' : '#cf9aa0', null);
			label(c, text, b.x + b.w / 2, b.y + b.h / 2, 15, on ? '#3a2547' : 'rgba(58,37,71,.5)', 'center', null);
		},
		heart: { full: '#ff7a8a', line: '#3a2547', empty: 'rgba(58,37,71,.45)', emptyLine: 'rgba(255,217,176,.6)' },
	},
	// glacier glass: deep blue glass with light streaks, bevelled glass tiles
	{
		snowy: false,
		bg(c: CanvasRenderingContext2D, vw: number, vh: number) {
			const g = c.createLinearGradient(0, 0, 0, vh);
			g.addColorStop(0, '#0b1a36');
			g.addColorStop(1, '#1e4270');
			c.fillStyle = g;
			c.fillRect(0, 0, vw, vh);
			c.save();
			c.transform(1, 0, -0.5, 1, 0, 0);
			for (let i = 0; i < 6; i++) {
				const x = i * 260 + 80;
				const sg = c.createLinearGradient(x, 0, x + 120, 0);
				sg.addColorStop(0, 'rgba(160,210,240,0)');
				sg.addColorStop(0.5, 'rgba(160,210,240,.07)');
				sg.addColorStop(1, 'rgba(160,210,240,0)');
				c.fillStyle = sg;
				c.fillRect(x, 0, 120, vh);
			}
			c.restore();
		},
		board(scale: number, grid: Cell[][]) {
			const cv = document.createElement('canvas');
			cv.width = Math.ceil(BW * scale);
			cv.height = Math.ceil(BH * scale);
			const c = cv.getContext('2d')!;
			c.scale(scale, scale);
			c.translate(-BX, -BY);
			c.fillStyle = 'rgba(10,30,60,.65)';
			rrect(c, BX, BY, BW, BH, 16);
			c.fill();
			c.strokeStyle = 'rgba(160,210,240,.5)';
			c.lineWidth = 2;
			rrect(c, BX + 1, BY + 1, BW - 2, BH - 2, 15);
			c.stroke();
			for (let y = 0; y < GR; y++) for (let x = 0; x < GC; x++) {
				const px = GX + x * CELL + 2, py = GY + y * CELL + 2, s = CELL - 4;
				const g = c.createLinearGradient(px, py, px + s, py + s);
				g.addColorStop(0, '#9fd0ec');
				g.addColorStop(1, '#5ca0c4');
				c.fillStyle = g;
				rrect(c, px, py, s, s, 6);
				c.fill();
				c.strokeStyle = 'rgba(240,250,255,.7)';
				c.lineWidth = 1.5;
				c.beginPath();
				c.moveTo(px + 4, py + s - 6);
				c.lineTo(px + 4, py + 4);
				c.lineTo(px + s - 6, py + 4);
				c.stroke();
				c.strokeStyle = 'rgba(255,255,255,.45)';
				c.beginPath();
				c.moveTo(px + 10, py + s - 10);
				c.lineTo(px + s - 10, py + 10);
				c.stroke();
				if (grid[y][x] === 'rock') drawRock(c, px + s / 2, py + s / 2 + 2, '#33507a', '#cfe6f7', 'rgba(5,15,35,.35)');
			}
			return cv;
		},
		button(c: CanvasRenderingContext2D, b: Box, text: string, on: boolean) {
			drawPill(c, b, on ? 'rgba(92,160,196,.28)' : 'rgba(92,160,196,.1)', on ? 'rgba(200,236,255,.6)' : 'rgba(200,236,255,.2)');
			label(c, text, b.x + b.w / 2, b.y + b.h / 2, 15, on ? '#e6f4ff' : 'rgba(200,230,250,.4)', 'center', null);
		},
		heart: { full: '#ff8fb0', line: 'rgba(230,246,255,.9)', empty: 'rgba(92,160,196,.18)', emptyLine: 'rgba(200,236,255,.45)', glow: 'rgba(255,150,190,.55)' },
	},
	// moonlit pond: night sky, moon and a snowfield, the board a frozen pond in a snowbank
	{
		snowy: true,
		bg: moonlitSky,
		live: moonlitStars,
		board(scale: number, grid: Cell[][]) {
			const cv = document.createElement('canvas');
			cv.width = Math.ceil(BW * scale);
			cv.height = Math.ceil(BH * scale);
			const c = cv.getContext('2d')!;
			c.scale(scale, scale);
			c.translate(-BX, -BY);
			// snowbank rim
			c.fillStyle = '#f4f8ff';
			rrect(c, BX, BY, BW, BH, 22);
			c.fill();
			c.strokeStyle = '#c9dbf0';
			c.lineWidth = 3;
			rrect(c, BX + 1.5, BY + 1.5, BW - 3, BH - 3, 21);
			c.stroke();
			// pond ice
			c.save();
			rrect(c, GX, GY, GC * CELL, GR * CELL, 14);
			c.clip();
			// the joints between tiles: deeper pond ice
			c.fillStyle = '#7fb3dc';
			c.fillRect(GX, GY, GC * CELL, GR * CELL);
			// each tile keeps the pond's light to deep blue, shading a little more toward the bottom right
			const mix = (a: number[], b: number[], u: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * u)).join(',')})`;
			const light = [184, 220, 244], deep = [140, 192, 230];
			for (let y = 0; y < GR; y++) for (let x = 0; x < GC; x++) {
				const u = (x / (GC - 1) + y / (GR - 1)) / 2;
				drawTile(c, GX + x * CELL, GY + y * CELL, mix(light, deep, u * 0.7), mix(light, deep, u * 0.7 + 0.3), '#6fa3cf');
			}
			// a few frost streaks across single tiles
			c.strokeStyle = 'rgba(255,255,255,.55)';
			c.lineWidth = 2;
			c.lineCap = 'round';
			for (const [tx, ty] of [[1, 1], [4, 2], [2, 4], [5, 5], [0, 7], [3, 8]]) {
				const sx = GX + tx * CELL + 12, sy = GY + ty * CELL + 30;
				c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + 16, sy - 9); c.stroke();
			}
			c.lineCap = 'butt';
			c.restore();
			for (let y = 0; y < GR; y++) for (let x = 0; x < GC; x++) {
				if (grid[y][x] !== 'rock') continue;
				drawMoonStone(c, GX + x * CELL + CELL / 2, GY + y * CELL + CELL / 2 + 2);
			}
			return cv;
		},
		button(c: CanvasRenderingContext2D, b: Box, text: string, on: boolean) {
			drawPill(c, b, on ? '#1d4478' : '#a9c2de', on ? '#0a1a36' : null);
			label(c, text, b.x + b.w / 2, b.y + b.h / 2, 15, on ? '#eef5ff' : 'rgba(18,40,74,.5)', 'center', null);
		},
		heart: { full: '#ff6b81', line: '#0a1a36', empty: 'rgba(10,26,54,.55)', emptyLine: 'rgba(211,222,238,.55)' },
	},
	// aurora night: dark teal sky with moving northern lights and blinking stars, frosted mint tiles on slate
	{
		snowy: false,
		live: auroraLights,
		bg(c: CanvasRenderingContext2D, vw: number, vh: number) {
			const g = c.createLinearGradient(0, 0, 0, vh);
			g.addColorStop(0, '#04121c');
			g.addColorStop(1, '#0d2e3a');
			c.fillStyle = g;
			c.fillRect(0, 0, vw, vh);
			// dark mountain line
			c.fillStyle = '#071a24';
			c.beginPath();
			c.moveTo(0, vh);
			for (let x = 0; x <= vw + 30; x += 30) c.lineTo(x, vh * 0.8 - Math.abs(Math.sin(x * 0.004)) * 90 - Math.abs(Math.sin(x * 0.011)) * 30);
			c.lineTo(vw, vh);
			c.fill();
		},
		board(scale: number, grid: Cell[][]) {
			const cv = document.createElement('canvas');
			cv.width = Math.ceil(BW * scale);
			cv.height = Math.ceil(BH * scale);
			const c = cv.getContext('2d')!;
			c.scale(scale, scale);
			c.translate(-BX, -BY);
			c.fillStyle = '#0e2a33';
			rrect(c, BX, BY, BW, BH, 16);
			c.fill();
			c.strokeStyle = 'rgba(110,240,200,.55)';
			c.lineWidth = 2;
			rrect(c, BX + 1, BY + 1, BW - 2, BH - 2, 15);
			c.stroke();
			for (let y = 0; y < GR; y++) for (let x = 0; x < GC; x++) {
				const px = GX + x * CELL + 2, py = GY + y * CELL + 2, s = CELL - 4;
				const g = c.createLinearGradient(px, py, px, py + s);
				g.addColorStop(0, (x + y) % 2 ? '#d6f7ee' : '#c8f0e6');
				g.addColorStop(1, (x + y) % 2 ? '#b4e6dc' : '#a8dcd2');
				c.fillStyle = g;
				rrect(c, px, py, s, s, 7);
				c.fill();
				c.fillStyle = 'rgba(255,255,255,.5)';
				rrect(c, px + 4, py + 4, s - 8, 4, 2);
				c.fill();
				if (grid[y][x] === 'rock') drawRock(c, px + s / 2, py + s / 2 + 2, '#3d5a63', '#e8fffa', 'rgba(0,20,25,.35)');
			}
			return cv;
		},
		button(c: CanvasRenderingContext2D, b: Box, text: string, on: boolean) {
			drawPill(c, b, on ? 'rgba(14,42,51,.9)' : 'rgba(14,42,51,.5)', on ? 'rgba(110,240,200,.8)' : 'rgba(110,240,200,.2)');
			label(c, text, b.x + b.w / 2, b.y + b.h / 2, 15, on ? '#bff8e6' : 'rgba(190,248,230,.35)', 'center', null);
		},
		heart: { full: '#ff7eb6', line: 'rgba(14,42,51,.95)', empty: 'rgba(14,42,51,.6)', emptyLine: 'rgba(110,240,200,.5)', glow: 'rgba(255,126,182,.7)' },
	},
];

/**
 * Moves a puzzle adds to the budget on top of its par. Generous early, then none, but never short,
 * so a run only runs out of moves through extra slides, undos and hints, never from the puzzles alone.
 */
export const spareMoves = (level: number) => (level < 3 ? 3 : level < 8 ? 2 : level < 12 ? 1 : 0);
const coinCount = (level: number) => (level < 2 ? 1 : level < 6 ? 2 : 3);

/**
 * One slide. Coins are collected as Lofi passes over them. The cave stops him only once it is open
 * (all coins collected, possibly earlier in this same slide); while shut it blocks like a rock.
 */
export function slide(p: Puzzle, x: number, y: number, mask: number, dx: number, dy: number) {
	const full = (1 << p.coins.length) - 1;
	const path: [number, number][] = [];
	for (;;) {
		const nx = x + dx;
		const ny = y + dy;
		if (nx < 0 || ny < 0 || nx >= GC || ny >= GR) break;
		const cell = p.grid[ny][nx];
		if (cell === 'rock' || (cell === 'exit' && mask !== full)) break;
		x = nx;
		y = ny;
		path.push([x, y]);
		const ci = p.coins.indexOf(y * GC + x);
		if (ci >= 0) mask |= 1 << ci;
		if (cell === 'exit') break;
	}
	return { x, y, mask, path, won: p.grid[y][x] === 'exit' };
}

/** Fewest slides to collect every coin and reach the cave, or -1 if it cannot be done. */
export function solvePuzzle(p: Puzzle) {
	const key = (x: number, y: number, m: number) => (m * GR + y) * GC + x;
	const seen = new Set([key(p.sx, p.sy, 0)]);
	let frontier: [number, number, number][] = [[p.sx, p.sy, 0]];
	for (let d = 1; frontier.length && d <= 30; d++) {
		const next: [number, number, number][] = [];
		for (const [x, y, m] of frontier) {
			for (const [dx, dy] of Object.values(DIRS)) {
				const r = slide(p, x, y, m, dx, dy);
				if (!r.path.length) continue;
				if (r.won) return d;
				const k = key(r.x, r.y, r.mask);
				if (seen.has(k)) continue;
				seen.add(k);
				next.push([r.x, r.y, r.mask]);
			}
		}
		frontier = next;
	}
	return -1;
}

/** The first slide of a shortest finish from this spot, and how many slides that finish takes. */
export function bestMove(p: Puzzle, x: number, y: number, mask: number): { dir: Dir; left: number } | null {
	const key = (x: number, y: number, m: number) => (m * GR + y) * GC + x;
	const seen = new Set([key(x, y, mask)]);
	let frontier: [number, number, number, Dir | null][] = [[x, y, mask, null]];
	for (let d = 1; frontier.length && d <= 30; d++) {
		const next: [number, number, number, Dir | null][] = [];
		for (const [fx, fy, m, first] of frontier) {
			for (const [dir, [dx, dy]] of Object.entries(DIRS) as [Dir, [number, number]][]) {
				const r = slide(p, fx, fy, m, dx, dy);
				if (!r.path.length) continue;
				if (r.won) return { dir: first ?? dir, left: d };
				const k = key(r.x, r.y, r.mask);
				if (seen.has(k)) continue;
				seen.add(k);
				next.push([r.x, r.y, r.mask, first ?? dir]);
			}
		}
		frontier = next;
	}
	return null;
}

/** A random puzzle that is solvable with every coin collected. Higher levels need a few more moves. */
export function makePuzzle(level: number): Puzzle {
	const want = Math.min(7, 3 + Math.floor(level / 3));
	const nCoins = coinCount(level);
	let fallback: Puzzle | null = null;
	for (let tries = 0; tries < 600; tries++) {
		const grid: Cell[][] = Array.from({ length: GR }, () => Array<Cell>(GC).fill('ice'));
		const density = 0.17 + Math.min(0.06, level * 0.006);
		for (let y = 0; y < GR; y++) for (let x = 0; x < GC; x++) if (Math.random() < density) grid[y][x] = 'rock';
		grid[Math.floor(rand(0, 3))][Math.floor(rand(0, GC))] = 'exit';
		const sx = Math.floor(rand(0, GC));
		const sy = GR - 1 - Math.floor(rand(0, 2));
		if (grid[sy][sx] !== 'ice') continue;
		const coins: number[] = [];
		for (let i = 0; i < 40 && coins.length < nCoins; i++) {
			const x = Math.floor(rand(0, GC));
			const y = Math.floor(rand(0, GR));
			const k = y * GC + x;
			if (grid[y][x] === 'ice' && !(x === sx && y === sy) && !coins.includes(k)) coins.push(k);
		}
		if (coins.length < nCoins) continue;
		const cand = { grid, sx, sy, coins, par: 0 };
		const par = solvePuzzle(cand);
		if (par < 0) continue;
		cand.par = par;
		if (par >= want && par <= want + 1) return cand;
		if (par >= 2 && (!fallback || Math.abs(par - want) < Math.abs(fallback.par - want))) fallback = cand;
	}
	if (fallback) return fallback;
	// always solvable last resort: an open board, one coin on the way up to the cave
	const grid: Cell[][] = Array.from({ length: GR }, () => Array<Cell>(GC).fill('ice'));
	grid[0][3] = 'exit';
	return { grid, sx: 3, sy: GR - 1, coins: [4 * GC + 3], par: 1 };
}

const cellXY = (x: number, y: number): Pt => ({ px: GX + x * CELL + CELL / 2, py: GY + y * CELL + CELL / 2 });

export class SlipperySlope implements Game {
	readonly id = 'slide' as const;
	state: GameState = 'idle';

	private vw = W;
	private vh = H;
	private foot = 0;

	private t = 0;
	private score = 0;
	private solved = 0;
	private parHits = 0;
	private coinsGot = 0;
	private level = 0;
	/** moves left in the shared budget */
	private budget = 0;
	/** the budget when this puzzle began, which a Restart gives back */
	private startBudget = 0;
	/** restarts left; out of moves with none left ends the run */
	private hearts = HEARTS;
	/** counts down after running out of moves with a heart left, then a heart is spent to restart */
	private refillT = 0;
	private texts: FloatText[] = [];
	private p!: Puzzle;
	private x = 0;
	private y = 0;
	private mask = 0;
	/** moves spent on this puzzle, restarts included (par is judged on these) */
	private moves = 0;
	private trail: { from: Pt; to: Pt }[] = [];
	private anim: { from: Pt; to: Pt; u: number; dur: number; path: [number, number][]; dir: Dir; mask: number; won: boolean } | null = null;
	private winT = 0;
	private endT = 0;
	private down: { x: number; y: number } | null = null;
	private restartBox = { x: GX, y: GY + GR * CELL + 20, w: 96, h: 32 };
	private undoBox = { x: GX + 106, y: GY + GR * CELL + 20, w: 96, h: 32 };
	private hintBox = { x: GX + 212, y: GY + GR * CELL + 20, w: 96, h: 32 };
	/** where Lofi was before each slide on this attempt, for Undo */
	private history: { x: number; y: number; mask: number }[] = [];
	/** par solves in a row */
	private streak = 0;
	/** direction the last hint pointed, shown until the next slide */
	private hint: Dir | null = null;
	/** fewest slides left to finish this puzzle from where Lofi stands */
	private need = 0;
	/** true while the budget is close to what this puzzle still needs; flashT pulses the counter */
	private low = false;
	private flashT = 0;
	private board: HTMLCanvasElement | null = null;
	private boardP: Puzzle | null = null;
	private boardTheme = -1;
	private boardScale = 0;
	/** the scene's background, drawn once per scene and view size since the night scenes are costly */
	private bg: HTMLCanvasElement | null = null;
	private bgKey = '';

	constructor(private host: GameHost) {
		this.reset();
	}

	resize(w: number, h: number, foot = 0) {
		this.vw = w;
		this.vh = h;
		this.foot = foot;
	}

	private get theme() {
		return Math.min(SCENES.length - 1, Math.floor(this.level / 10));
	}

	get snowy() {
		return SCENES[this.theme].snowy;
	}

	/**
	 * The board is laid out in a W by H frame, centred in the window. Its content runs from the score
	 * at the top to the buttons, which hang below the frame, so it is lifted to sit in the true middle.
	 */
	private offset() {
		return { ox: (this.vw - W) / 2, oy: (this.vh - H) / 2 - LIFT };
	}

	reset() {
		this.t = 0;
		this.score = 0;
		this.solved = 0;
		this.parHits = 0;
		this.coinsGot = 0;
		this.level = 0;
		this.texts = [];
		this.down = null;
		this.endT = 0;
		this.budget = 0;
		this.hearts = HEARTS;
		this.refillT = 0;
		this.streak = 0;
		this.low = false;
		this.flashT = 0;
		this.next();
	}

	start() {
		// from the menu, play the puzzle the menu was already showing instead of rolling a new one
		const fresh = this.state === 'idle' && this.level === 0 && this.solved === 0 && this.moves === 0;
		if (fresh) {
			this.place();
			this.texts = [];
		} else this.reset();
		this.state = 'play';
	}

	/** Load the next puzzle and add its moves to the budget. */
	private next() {
		this.p = makePuzzle(this.level);
		this.budget += this.p.par + spareMoves(this.level);
		this.startBudget = this.budget;
		this.moves = 0;
		this.place();
	}

	/** Put Lofi back on the start square with no coins. Moves already spent stay spent. */
	private place() {
		this.x = this.p.sx;
		this.y = this.p.sy;
		this.mask = 0;
		this.trail = [];
		this.anim = null;
		this.winT = 0;
		this.hint = null;
		this.history = [];
		this.checkLow();
	}

	private get canUndo() {
		return this.state === 'play' && !this.anim && !this.winT && this.history.length > 0 && this.budget > UNDO_COST;
	}

	/** Take back the last slide: Lofi goes back and any coins it picked up return. Costs UNDO_COST moves. */
	private undo() {
		if (!this.canUndo) {
			this.host.sfx.land();
			return;
		}
		const h = this.history.pop()!;
		this.x = h.x;
		this.y = h.y;
		this.mask = h.mask;
		this.trail.pop();
		this.budget -= UNDO_COST;
		this.moves += UNDO_COST;
		this.hint = null;
		const c = cellXY(this.x, this.y);
		this.text(`-${UNDO_COST} move`, c.px, c.py - 30, COLORS.ice, 14);
		this.host.sfx.click();
		this.checkLow();
	}

	/** Work out how many slides this puzzle still needs, and warn once when the budget gets close to it. */
	private checkLow() {
		this.need = bestMove(this.p, this.x, this.y, this.mask)?.left ?? 0;
		const low = this.budget <= Math.max(3, this.need + 1);
		if (low && !this.low && this.state === 'play') {
			this.flashT = 1.2;
			this.host.sfx.warn();
		}
		this.low = low;
	}

	/** Restart is offered while a heart is left and the puzzle is not already fresh. */
	private get canRestart() {
		const fresh = this.mask === 0 && this.x === this.p.sx && this.y === this.p.sy && this.budget === this.startBudget;
		return this.state === 'play' && !this.winT && !this.anim && !fresh && this.hearts > 0;
	}

	/** Spend a heart: Lofi goes back to the start with the moves the puzzle began with. */
	private restart() {
		if (!this.canRestart) {
			if (this.state === 'play' && !this.anim && !this.winT) this.host.sfx.land();
			return;
		}
		this.hearts--;
		this.refillT = 0;
		this.budget = this.startBudget;
		this.moves = 0;
		this.place();
		const c = cellXY(this.x, this.y);
		this.text('-1 heart', c.px, c.py - 30, COLORS.ember, 14);
		this.host.sfx.click();
	}

	/** A hint is offered only while there is a way out and enough moves to pay for it and still finish. */
	private get canHint() {
		return this.state === 'play' && !this.anim && !this.winT && !this.hint && this.need > 0 && this.budget - HINT_COST >= this.need;
	}

	/**
	 * Show the next best slide for HINT_COST moves. It charges nothing when Lofi has slid somewhere with
	 * no way out, or when paying would leave too few moves to finish.
	 */
	private useHint() {
		if (this.state !== 'play' || this.anim || this.winT || this.hint) return;
		const b = bestMove(this.p, this.x, this.y, this.mask);
		if (!b || this.budget - HINT_COST < b.left) {
			this.host.sfx.land();
			return;
		}
		this.budget -= HINT_COST;
		this.hint = b.dir;
		const c = cellXY(this.x, this.y);
		this.text(`-${HINT_COST} moves`, c.px, c.py - 30, COLORS.ice, 14);
		this.host.sfx.click();
		this.checkLow();
	}

	private text(txt: string, x: number, y: number, col: string, size = 18, life = 1) {
		this.texts.push({ txt, x, y, col, size, life });
	}

	private move(dir: Dir) {
		if (this.state !== 'play' || this.anim || this.winT || this.budget <= 0) return;
		const [dx, dy] = DIRS[dir];
		const r = slide(this.p, this.x, this.y, this.mask, dx, dy);
		if (!r.path.length) {
			this.host.sfx.land();
			return;
		}
		this.history.push({ x: this.x, y: this.y, mask: this.mask });
		this.moves++;
		this.budget--;
		this.hint = null;
		const from = cellXY(this.x, this.y);
		const to = cellXY(r.x, r.y);
		this.anim = { from, to, u: 0, dur: Math.max(0.08, r.path.length * 0.07), path: r.path, dir, mask: r.mask, won: r.won };
		this.trail.push({ from, to });
		this.x = r.x;
		this.y = r.y;
		this.host.sfx.whoosh();
	}

	private get full() {
		return (1 << this.p.coins.length) - 1;
	}

	update(dt: number) {
		if (this.state !== 'play' && this.state !== 'ending') return;
		this.t += dt;
		this.texts = updateTexts(this.texts, dt);
		if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);
		if (this.state === 'ending') {
			this.endT -= dt;
			if (this.endT <= 0) this.finish();
			return;
		}
		if (this.anim) {
			const a = this.anim;
			a.u = Math.min(1, a.u + dt / a.dur);
			const cx = a.from.px + (a.to.px - a.from.px) * a.u;
			const cy = a.from.py + (a.to.py - a.from.py) * a.u;
			// pick coins up as Lofi actually passes them, so the sound matches the picture
			this.p.coins.forEach((k, i) => {
				if (this.mask & (1 << i) || !(a.mask & (1 << i))) return;
				const c = cellXY(k % GC, Math.floor(k / GC));
				if (Math.hypot(c.px - cx, c.py - cy) < 22 || a.u >= 1) {
					this.mask |= 1 << i;
					this.host.sfx.flake();
					if (this.mask === this.full) this.caveOpenText();
				}
			});
			if (a.u >= 1) {
				this.anim = null;
				if (a.won) this.win();
				else {
					this.host.sfx.land();
					if (this.budget > 0) this.checkLow();
					else if (this.hearts > 0) this.outOfMovesWithHeart();
					else this.outOfMoves();
				}
			}
		}
		if (this.refillT > 0) {
			this.refillT -= dt;
			if (this.refillT <= 0) this.restart();
		}
		if (this.winT > 0) {
			this.winT -= dt;
			if (this.winT <= 0) {
				this.winT = 0;
				this.level++;
				this.next();
			}
		}
	}

	/** "Cave open!" goes just under the cave, kept inside the board, so it never meets the win popup above it. */
	private caveOpenText() {
		for (let y = 0; y < GR; y++)
			for (let x = 0; x < GC; x++)
				if (this.p.grid[y][x] === 'exit') {
					const c = cellXY(x, y);
					this.text('Cave open!', Math.min(Math.max(c.px, GX + 52), GX + GC * CELL - 52), c.py + 40, COLORS.gold, 16);
				}
	}

	private win() {
		this.solved++;
		const nCoins = this.p.coins.length;
		this.coinsGot += nCoins;
		const mult = pointsMult(this.level);
		let pts = (SOLVE_PTS + nCoins * COIN_PTS) * mult;
		const c = cellXY(this.x, this.y);
		if (this.moves <= this.p.par) {
			this.streak++;
			pts += PAR_PTS * mult + streakBonus(this.streak);
			this.parHits++;
			this.text(`Par! +${pts}`, c.px, c.py - 30, COLORS.gold, 20);
			if (this.streak >= 2) this.text(`${this.streak} in a row`, c.px, c.py - 8, COLORS.snow, 13);
			this.host.sfx.perfect(Math.min(5, 2 + this.streak));
		} else {
			this.streak = 0;
			this.text(`+${pts}`, c.px, c.py - 30, COLORS.snow, 20);
			this.host.sfx.perfect(0);
		}
		this.score += pts;
		this.winT = 0.7;
	}

	/** Out of moves with a heart left: say so, then a heart is spent and the puzzle starts over by itself. */
	private outOfMovesWithHeart() {
		const c = cellXY(this.x, this.y);
		this.text('Out of moves', c.px, c.py - 30, COLORS.ember, 18);
		this.host.sfx.warn();
		this.refillT = 0.9;
	}

	/** A small heart centred at (x, y) in the scene's style, filled while it is still there. */
	private heart(c: CanvasRenderingContext2D, st: Scene['heart'], x: number, y: number, s: number, full: boolean) {
		c.beginPath();
		c.moveTo(x, y + s * 0.9);
		c.bezierCurveTo(x - s * 1.4, y, x - s * 0.9, y - s * 1.1, x, y - s * 0.4);
		c.bezierCurveTo(x + s * 0.9, y - s * 1.1, x + s * 1.4, y, x, y + s * 0.9);
		c.closePath();
		c.save();
		if (full && st.glow) {
			c.shadowColor = st.glow;
			c.shadowBlur = 10;
		}
		c.fillStyle = full ? st.full : st.empty;
		c.fill();
		c.restore();
		c.lineWidth = 2;
		c.strokeStyle = full ? st.line : st.emptyLine;
		c.stroke();
		// a small shine on a full heart
		if (full) {
			c.fillStyle = 'rgba(255,255,255,.55)';
			ell(c, x - s * 0.42, y - s * 0.32, s * 0.22, s * 0.16, -0.6);
		}
	}

	private outOfMoves() {
		this.state = 'ending';
		this.endT = 1.1;
		const c = cellXY(this.x, this.y);
		this.text('Out of moves', c.px, c.py - 30, COLORS.ember, 18);
		this.host.sfx.splash();
	}

	private finish() {
		this.state = 'over';
		this.host.onOver({
			game: this.id,
			score: this.score,
			durationMs: Math.round(this.t * 1000),
			headline: 'Out of moves',
			stats: [
				{ label: 'Puzzles', value: String(this.solved) },
				{ label: 'At par', value: String(this.parHits) },
				{ label: 'Sui coins', value: String(this.coinsGot) },
				{ label: 'Reached', value: `Puzzle ${this.level + 1}` },
			],
		});
	}

	// ---------- input ----------
	pointerDown(x: number, y: number) {
		const { ox, oy } = this.offset();
		this.down = { x: x - ox, y: y - oy };
	}
	pointerMove() {}
	pointerUp(x?: number, y?: number) {
		const d = this.down;
		this.down = null;
		if (!d || x === undefined || y === undefined) return;
		const { ox, oy } = this.offset();
		x -= ox;
		y -= oy;
		const b = this.restartBox;
		const inside = (r: { x: number; y: number; w: number; h: number }) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
		if (inside(b)) {
			this.restart();
			return;
		}
		if (inside(this.hintBox)) {
			this.useHint();
			return;
		}
		if (inside(this.undoBox)) {
			this.undo();
			return;
		}
		let dx = x - d.x;
		let dy = y - d.y;
		if (Math.hypot(dx, dy) < 24) {
			const p = cellXY(this.x, this.y);
			dx = x - p.px;
			dy = y - p.py;
			if (Math.hypot(dx, dy) < 14) return;
		}
		this.move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
	}
	keyDown(key: string) {
		const map: Record<string, Dir> = {
			ArrowUp: 'up', w: 'up', W: 'up',
			ArrowDown: 'down', s: 'down', S: 'down',
			ArrowLeft: 'left', a: 'left', A: 'left',
			ArrowRight: 'right', d: 'right', D: 'right',
		};
		if (map[key]) {
			this.move(map[key]);
			return true;
		}
		if (key === 'r' || key === 'R') {
			this.restart();
			return true;
		}
		if (key === 'h' || key === 'H') {
			this.useHint();
			return true;
		}
		if (key === 'u' || key === 'U' || key === 'z' || key === 'Z' || key === 'Backspace') {
			this.undo();
			return true;
		}
		return false;
	}
	keyUp() {}
	releaseInput() {
		this.down = null;
	}

	// ---------- drawing ----------
	private drawCave(c: CanvasRenderingContext2D, cx: number, cy: number, open: boolean, t: number, left: number) {
		if (open) {
			c.fillStyle = `rgba(255,207,92,${0.3 + 0.15 * Math.sin(t * 4)})`;
			ell(c, cx, cy - 2, 23, 23);
		}
		c.fillStyle = '#eef7ff';
		c.beginPath();
		c.arc(cx, cy, 19, Math.PI, 0);
		c.lineTo(cx + 19, cy + 14);
		c.lineTo(cx - 19, cy + 14);
		c.closePath();
		c.fill();
		// shut: the mouth is packed with snow; open: dark entrance
		c.fillStyle = open ? COLORS.night : '#b9d3ec';
		c.beginPath();
		c.arc(cx, cy + 2, 12, Math.PI, 0);
		c.lineTo(cx + 12, cy + 14);
		c.lineTo(cx - 12, cy + 14);
		c.closePath();
		c.fill();
		c.strokeStyle = COLORS.outline;
		c.lineWidth = 2;
		c.beginPath();
		c.arc(cx, cy, 19, Math.PI, 0);
		c.stroke();
		if (!open) label(c, String(left), cx, cy + 6, 13, COLORS.night2, 'center', null);
	}

	/** A chevron pointing dir, centred on (cx, cy). */
	private chevron(c: CanvasRenderingContext2D, cx: number, cy: number, dir: Dir, size: number) {
		const a = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir];
		c.save();
		c.translate(cx, cy);
		c.rotate(a);
		c.beginPath();
		c.moveTo(-size * 0.5, -size * 0.7);
		c.lineTo(size * 0.5, 0);
		c.lineTo(-size * 0.5, size * 0.7);
		c.stroke();
		c.restore();
	}

	draw(c: CanvasRenderingContext2D, t: number) {
		const { theme } = this;
		const scene = SCENES[theme];
		const scale = Math.abs(c.getTransform().a) || 1;
		const key = `${theme} ${this.vw} ${this.vh} ${this.foot} ${scale}`;
		if (!this.bg || this.bgKey !== key) {
			const cv = document.createElement('canvas');
			cv.width = Math.ceil(this.vw * scale);
			cv.height = Math.ceil(this.vh * scale);
			const bc = cv.getContext('2d')!;
			bc.scale(scale, scale);
			scene.bg(bc, this.vw, this.vh, this.foot);
			this.bg = cv;
			this.bgKey = key;
		}
		c.drawImage(this.bg, 0, 0, this.vw, this.vh);
		scene.live?.(c, this.vw, this.vh, t);
		const { ox, oy } = this.offset();
		c.save();
		c.translate(ox, oy);

		const coinsLeft = this.p.coins.length - [...this.p.coins.keys()].filter((i) => this.mask & (1 << i)).length;
		// the frame, tiles and rocks only change per puzzle, so they are drawn once into a cached canvas
		if (!this.board || this.boardP !== this.p || this.boardTheme !== theme || this.boardScale !== scale) {
			this.board = scene.board(scale, this.p.grid);
			this.boardP = this.p;
			this.boardTheme = theme;
			this.boardScale = scale;
		}
		// some themes make the picture a little larger than the board, for its shadow
		c.drawImage(this.board, BX, BY, this.board.width / scale, this.board.height / scale);
		for (let y = 0; y < GR; y++) {
			for (let x = 0; x < GC; x++) {
				if (this.p.grid[y][x] === 'exit') {
					this.drawCave(c, GX + x * CELL + CELL / 2, GY + y * CELL + CELL / 2 + 4, coinsLeft === 0, t, coinsLeft);
				}
			}
		}
		this.p.coins.forEach((k, i) => {
			if (this.mask & (1 << i)) return;
			const p = cellXY(k % GC, Math.floor(k / GC));
			drawSuiCoin(c, p.px, p.py, 11, t, i);
		});

		c.strokeStyle = 'rgba(98,140,200,.5)';
		c.lineWidth = 2;
		for (const s of this.trail) {
			const horizontal = s.from.py === s.to.py;
			for (const k of [-1, 1]) {
				const ox2 = horizontal ? 0 : 5 * k;
				const oy2 = horizontal ? 5 * k : 0;
				c.beginPath();
				c.moveTo(s.from.px + ox2, s.from.py + 14 + oy2);
				c.lineTo(s.to.px + ox2, s.to.py + 14 + oy2);
				c.stroke();
			}
		}

		let lx: number;
		let ly: number;
		if (this.anim) {
			const a = this.anim;
			lx = a.from.px + (a.to.px - a.from.px) * a.u;
			ly = a.from.py + (a.to.py - a.from.py) * a.u;
		} else {
			const p = cellXY(this.x, this.y);
			lx = p.px;
			ly = p.py;
		}
		const dir = this.anim?.dir;
		const hopUp = this.winT > 0 ? Math.sin(((0.7 - this.winT) / 0.7) * Math.PI) * 14 : 0;
		// small enough that on the top row his head stays inside the board's frame
		drawLofiArt(c, lx, ly + 20 - hopUp, 0.34, {
			t,
			lean: dir === 'left' ? -0.25 : dir === 'right' ? 0.25 : 0,
			arms: this.winT > 0 ? 1 : this.anim ? 0.5 : 0,
			flip: dir === 'left',
		});
		// hint: a pulsing gold arrow beside Lofi pointing the way to slide
		if (this.hint && !this.anim) {
			const [dx, dy] = DIRS[this.hint];
			const p = cellXY(this.x, this.y);
			const bob = 4 * Math.sin(t * 8);
			c.strokeStyle = COLORS.gold;
			c.lineWidth = 5;
			c.lineCap = 'round';
			c.lineJoin = 'round';
			this.chevron(c, p.px + dx * (30 + bob), p.py + dy * (30 + bob), this.hint, 12);
			c.lineCap = 'butt';
			c.lineJoin = 'miter';
		}
		drawTexts(c, this.texts);

		// HUD: score left, moves left in the middle, puzzle and hearts right
		const low = this.low && this.state === 'play';
		const pulse = this.flashT > 0 ? 1 + 0.25 * Math.abs(Math.sin(this.flashT * 10)) : 1;
		const mult = pointsMult(this.level);
		label(c, String(this.score), 26, 56, 38, COLORS.score, 'left');
		if (this.streak >= 2) label(c, `${this.streak} in a row`, 26, 88, 12, COLORS.gold, 'left');
		label(c, String(this.budget), W / 2, 56, Math.round(30 * pulse), low ? COLORS.ember : COLORS.snow);
		label(c, this.budget === 1 ? 'move left' : 'moves left', W / 2, 80, 12, low ? COLORS.ember : COLORS.ice);
		label(c, `Puzzle ${this.level + 1}${mult > 1 ? `  x${mult}` : ''}`, W - 20, 52, 13, COLORS.ice, 'right');
		for (let i = 0; i < HEARTS; i++) this.heart(c, scene.heart, W - 30 - (HEARTS - 1 - i) * 24, 76, 9, i < this.hearts);

		// outside a run the footer is on show; in a short window it lies over the buttons, so they stay out of it
		const running = this.state === 'play' || this.state === 'ending';
		if (running || oy + this.restartBox.y + this.restartBox.h <= this.vh - this.foot) {
			scene.button(c, this.restartBox, 'Restart', this.canRestart);
			scene.button(c, this.undoBox, `Undo  -${UNDO_COST}`, this.canUndo);
			scene.button(c, this.hintBox, `Hint  -${HINT_COST}`, this.canHint);
		}
		c.restore();
	}
}
