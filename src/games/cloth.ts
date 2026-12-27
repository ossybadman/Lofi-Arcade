/**
 * Drawing cloth in the style of the Lofi art: a dark outline, one flat color, and one darker shade. What is close to him is
 * drawn along the edges of his body (body.ts), so it bends the way he does.
 */
import { at, run, type Tube, type XY } from './body';
import { COLORS, ell } from './draw';

export type C = CanvasRenderingContext2D;
export type Colors = readonly [color: string, dark: string];

export const WHITE = '#f4f8ff';
/** the shade of white knitting */
export const KNIT = '#b9c9df';
export const GOLD: Colors = ['#ffcf4a', '#e0952a'];
export const BLUE: Colors = ['#2b66e0', '#1c49b8'];
export const NAVY: Colors = ['#24345e', '#17233f'];
export const DARK = '#2b2f3a';
export const LEATHER: Colors = ['#8a5a2b', '#68401a'];
/** warm fur and fleece */
export const CREAM: Colors = ['#f1e2c4', '#d9c49b'];

let pen = 1;
/** Draws with outlines this many times as thick. Pictures of one thing are all of one size, while a crown is small and a parka is big. */
export function withPen(times: number, paint: () => void) {
	pen = times;
	try {
		paint();
	} finally {
		pen = 1;
	}
}
export function ink(c: C, w = 1.6, { path, cap = 'round' }: { path?: Path2D; cap?: CanvasLineCap } = {}) {
	c.lineWidth = w * pen;
	c.strokeStyle = COLORS.outline;
	c.lineJoin = 'round';
	c.lineCap = cap;
	if (path) c.stroke(path);
	else c.stroke();
}
/** One smooth line through these points, on from where the pen is, or as a line of its own. */
export function through(c: C, points: readonly XY[], fresh = false) {
	points.forEach(([x, y], i) => {
		if (!i) return fresh ? c.moveTo(x, y) : c.lineTo(x, y);
		const [o, a, e] = [points[i - 2] ?? points[i - 1], points[i - 1], points[i + 1] ?? points[i]];
		c.bezierCurveTo(a[0] + (x - o[0]) / 6, a[1] + (y - o[1]) / 6, x - (e[0] - a[0]) / 6, y - (e[1] - a[1]) / 6, x, y);
	});
}
/** From one side of a part of him to the other. In the middle the line is `bow` further along it. */
export function across(c: C, t: Tube, u0: number, u1: number, v: number, bow: number) {
	const [[ax, ay], [bx, by], [px, py], [qx, qy]] = [at(t, u0, v), at(t, u1, v), at(t, 0.5, v - 0.05), at(t, 0.5, v + 0.05)];
	const far = Math.hypot(qx - px, qy - py) || 1;
	c.quadraticCurveTo((ax + bx) / 2 + ((qx - px) / far) * bow * 2, (ay + by) / 2 + ((qy - py) / far) * bow * 2, bx, by);
}
interface Band {
	/** from where to where across him: 0 is his edge in the shade, 1 his edge in the light */
	u?: readonly [from: number, to: number];
	/** how far its two ends hang down in the middle */
	bow?: readonly [top: number, end: number];
}
/** The closed line round a piece of a part of him, from v0 to v1 along it. All of them go round the same way, so two together are one. */
export function band(c: C, t: Tube, v0: number, v1: number, { u = [0, 1], bow = [0, 0] }: Band = {}) {
	const [[ax, ay], [bx, by], [px, py], [qx, qy]] = [at(t, 0, 0.5), at(t, 1, 0.5), at(t, 0.5, 0.4), at(t, 0.5, 0.6)];
	const [from, to] = (bx - ax) * (qy - py) - (by - ay) * (qx - px) > 0 ? u : [u[1], u[0]];
	through(c, run(t, from, v0, v1), true);
	across(c, t, from, to, v1, bow[1]);
	through(c, run(t, to, v1, v0));
	across(c, t, to, from, v0, bow[0]);
	c.closePath();
}
/** A piece of cloth with its outline. `shape` makes its line, and what `inside` paints never goes past it. */
export function cloth(c: C, line: number, color: string, shape: () => void, inside?: () => void) {
	c.save();
	c.beginPath();
	shape();
	ink(c, line * 2);
	c.fillStyle = color;
	c.fill();
	if (inside) {
		c.clip();
		inside();
	}
	c.restore();
}
/** The line round some points, as a rubber band lies round them. */
export function around(points: readonly XY[]): XY[] {
	const half = (sorted: readonly XY[]) => {
		const line: XY[] = [];
		for (const p of sorted) {
			for (let a = line.at(-2), b = line.at(-1); a && b && (b[0] - a[0]) * (p[1] - a[1]) <= (b[1] - a[1]) * (p[0] - a[0]); a = line.at(-2), b = line.at(-1)) line.pop();
			line.push(p);
		}
		return line.slice(0, -1);
	};
	const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	return [...half(sorted), ...half(sorted.reverse())];
}
/** Paints everything `shape` makes a line round. */
export function fill(c: C, color: string, shape: () => void) {
	c.beginPath();
	shape();
	c.fillStyle = color;
	c.fill();
}
/** A line on the cloth. */
export function draw(c: C, color: string, width: number, shape: () => void) {
	c.beginPath();
	shape();
	c.strokeStyle = color;
	c.lineWidth = width;
	c.lineJoin = 'round';
	c.lineCap = 'round';
	c.stroke();
}
/** Straight from one corner to the next. */
export const corners = (c: C, points: readonly XY[]) => points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
export const dot = (c: C, [x, y]: XY, r: number, color: string, line = 0) => {
	c.fillStyle = color;
	ell(c, x, y, r, r);
	// a thicker one would hide it
	if (line) ink(c, line / Math.max(1, pen));
};

/** A line of its own from one side of him to the other. */
export function crossing(c: C, t: Tube, u0: number, u1: number, v: number, bow = 0) {
	c.moveTo(...at(t, u0, v));
	across(c, t, u0, u1, v, bow);
}
/** The line of an oval, on a path that is there already. */
export const oval = (c: C, x: number, y: number, rx: number, ry: number) => {
	for (let i = 0; i <= 28; i++) {
		const a = (i / 28) * Math.PI * 2;
		const [px, py] = [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
		if (i) c.lineTo(px, py);
		else c.moveTo(px, py);
	}
	c.closePath();
};
