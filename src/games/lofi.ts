/**
 * Lofi the Yeti in the official drawings, traced line by line in lofi-lines.ts.
 * A drawing is always painted whole. It can lean, squash, flip and fade, and nothing in it ever bends.
 * Where he moves all the time he is our own drawing with joints instead: see lofi-figure.ts.
 */
import { bodyOf, type Side, type Still } from './body';
import { dressed } from './clothes';
import { ell } from './draw';
import { AGAIN, COIN, LINES, OVER } from './lofi-lines';
import type { Wearer } from './wearer';

/** The colors of the official pictures. */
export const PAINT = {
	ink: '#0c101a',
	fur: '#ffffff',
	shade: '#d0d4db',
	skin: '#6298cb',
	dusk: '#627a92',
	chin: '#d2d5d9',
	jaw: '#bebec0',
	ear: '#5f7284',
	pole: '#98a3ab',
	green: '#00961c',
	lime: '#18b84a',
	coin: '#8ddde8',
	rim: '#98d9e4',
	dim: '#7ac8d2',
	drop: '#ffffff',
};
type Color = keyof typeof PAINT;
type Drawing = keyof typeof LINES;

/** Which drawing: standing, both arms up, or the same with a Sui coin over his head. */
export type Pose = 'stand' | 'up' | 'coin';

export interface Look {
	pose?: Pose;
	/** Which way he looks: 1 is right, -1 is left. */
	side?: number;
	/** How high above the ground he is. His shadow stays on it. */
	up?: number;
	/** Tilt all of him around his feet. */
	lean?: number;
	/** 1 is pressed down as far as he goes, below 0 he is stretched. */
	squash?: number;
	alpha?: number;
	/** The shadow under his feet (default true). */
	shadow?: boolean;
	/** The time, for cloth that sways. */
	t?: number;
}

/** How wide the official outline is, and how thin it may get when he is drawn small. */
const OUTLINE = 0.9;
const OUTLINE_MIN = 1;
/** How wide a pen has to go over his ink at this size, in his own units, or 0 when he is big enough. */
export const extraInk = (s: number) => (Math.max(0, OUTLINE_MIN - OUTLINE * s) * 2) / s;

/** The same drawing for the page: SVG shapes in the order they are painted, in twentieths of a unit. */
export const shapes = (name: Drawing) =>
	Object.entries(LINES[name]).map(([color, d]) => ({
		d,
		fill: PAINT[color as Color],
		transform: color === 'drop' ? `translate(${COIN.x * 20} ${COIN.y * 20})` : undefined,
	}));

const paths = new Map<Drawing, [Color, Path2D][]>();
function linesOf(name: Drawing) {
	let lines = paths.get(name);
	if (!lines) {
		lines = Object.entries(LINES[name]).map(([color, line]) => [color as Color, new Path2D(line)]);
		paths.set(name, lines);
	}
	return lines;
}

function paint(c: CanvasRenderingContext2D, name: Drawing, side: number, s: number) {
	for (const [color, line] of linesOf(name)) {
		c.fillStyle = PAINT[color];
		if (color !== 'drop') {
			c.fill(line);
			const more = extraInk(s);
			if (color === 'ink' && more) {
				c.strokeStyle = PAINT.ink;
				c.lineWidth = more * 20;
				c.lineJoin = 'round';
				c.stroke(line);
			}
			continue;
		}
		// the Sui drop keeps its shape when he turns around
		c.save();
		c.translate(COIN.x * 20, COIN.y * 20);
		if (side < 0) c.scale(-1, 1);
		c.fill(line);
		c.restore();
	}
}

/** Where his hands are in each drawing, the left one and the right one: from left to right and from top to bottom. */
const HANDS: Record<Still, readonly [Box, Box]> = {
	stand: [[-24.5, -12.5, -61, -50], [18.5, 30, -59.5, -49]],
	up: [[-18.5, -5.5, -134, -122], [5.5, 17.5, -137.5, -124]],
};
type Box = readonly [left: number, right: number, top: number, bottom: number];
const hands = new Map<string, Path2D>();
/** The lines of one color inside a box. */
function inBox(name: Still, color: 'skin' | 'dusk', side: Side) {
	const key = name + color + side;
	let path = hands.get(key);
	if (!path) {
		const [left, right, top, bottom] = HANDS[name][side].map((v) => v * 20);
		const line = ((LINES[name] as Partial<Record<Color, string>>)[color] ?? '').split('M').slice(1).filter((part) => {
			let [x, y] = [0, 0];
			const steps = (part.match(/-?\d+/g) ?? []).map(Number);
			return steps.every((v, i) => (i % 2 ? (y += v) >= top && y <= bottom : (x += v) >= left && x <= right));
		});
		path = new Path2D(line.map((part) => 'M' + part).join(''));
		hands.set(key, path);
	}
	return path;
}

const rests: Partial<Record<Drawing, Path2D>> = {};
/** From here on only what is drawn beside his arms shows: they stay in front. */
function spare(c: CanvasRenderingContext2D, name: Drawing) {
	if (!OVER[name]) return;
	c.scale(1 / 20, 1 / 20);
	c.clip((rests[name] ??= new Path2D(`M-9999-9999h19998v19998h-19998z${OVER[name]}`)), 'evenodd');
	c.scale(20, 20);
}

const fronts: Partial<Record<Still, Path2D>> = {};
/** His head once more, over what he wears. */
function again(c: CanvasRenderingContext2D, name: Still, side: number, s: number) {
	c.save();
	c.scale(1 / 20, 1 / 20);
	c.clip((fronts[name] ??= new Path2D(AGAIN[name])));
	paint(c, name, side, s);
	c.restore();
}

/** Where a point of his drawing is, seen from his feet. */
export function spot(s: number, { side = 1, lean = 0, squash = 0 }: Look, x: number, y: number) {
	const px = x * s * side * (1 + squash * 0.12);
	const py = y * s * (1 - squash * 0.15);
	return { x: px * Math.cos(lean) - py * Math.sin(lean), y: px * Math.sin(lean) + py * Math.cos(lean) };
}

let sheet: HTMLCanvasElement | undefined;

/** Him see through. He is put together on a sheet of his own first, or his ink would show through his fur. `paint` has his feet at (0, 0). */
export function faded(c: CanvasRenderingContext2D, alpha: number, x: number, y: number, size: number, paint: (g: CanvasRenderingContext2D) => void) {
	const m = c.getTransform();
	const k = Math.hypot(m.a, m.b);
	sheet ??= document.createElement('canvas');
	sheet.width = sheet.height = Math.ceil(size * k);
	const g = sheet.getContext('2d');
	if (!g) return;
	g.scale(k, k);
	g.translate(size / 2, size * 0.7);
	paint(g);
	c.save();
	c.globalAlpha = alpha;
	c.drawImage(sheet, x - size / 2, y - size * 0.7, size, size);
	c.restore();
}

/** Lofi standing at (x, y). At s = 1 he is 117 units tall. */
export function drawLofi(c: CanvasRenderingContext2D, x: number, y: number, s: number, look: Look = {}) {
	const { pose = 'stand', side = 1, up = 0, lean = 0, squash = 0, alpha = 1, shadow = true, t = 0 } = look;
	if (shadow) {
		const size = s * Math.max(0.3, 1 - up / 130);
		c.fillStyle = 'rgba(20,45,90,.22)';
		ell(c, x, y, 28 * size, 6.5 * size);
	}
	if (alpha < 1) {
		faded(c, alpha, x, y - up, 260 * s, (g) => drawLofi(g, 0, 0, s, { ...look, up: 0, alpha: 1, shadow: false }));
		return;
	}
	c.save();
	c.translate(x, y - up);
	c.rotate(lean);
	c.scale(s * (1 + squash * 0.12) * side, s * (1 - squash * 0.15));
	const name = pose === 'coin' ? 'up' : pose;
	const him: Wearer = {
		body: bodyOf(name),
		line: Math.max(1, 1 / s),
		t,
		hand: (which, color, dark) => {
			c.save();
			c.scale(1 / 20, 1 / 20);
			for (const [part, paint] of [['skin', color], ['dusk', dark]] as const) {
				c.fillStyle = paint;
				c.fill(inBox(name, part, which));
			}
			c.restore();
		},
	};
	dressed(c, him, {
		paint: () => {
			c.save();
			c.scale(1 / 20, 1 / 20);
			if (pose === 'coin') paint(c, 'coin', side, s);
			paint(c, name, side, s);
			c.restore();
		},
		spare: () => spare(c, name),
		again: () => again(c, name, side, s),
	});
	c.restore();
}
