/** The words that pop up in a game, and whether they keep clear of Lofi whatever he has on. */
import type { FloatText } from '../src/games/draw.js';
import type { ItemId } from '../src/games/outfit.js';
import type { Paper } from './paper.js';
import { corners } from './spots.js';
import type { XY } from './wearing.js';

/** Nothing, and everything that makes him taller, wider at the top or bigger at the feet. */
export const HEADS: ItemId[][] = [[], ['crown'], ['beanie'], ['helmet'], ['cap', 'boots'], ['parka', 'pack'], ['furhat', 'fleece', 'sneakers'], ['phones', 'hoodie', 'mittens'], ['crown', 'cape', 'scarf', 'goggles', 'boots']];

/** Every spot on these lines, no two of them farther apart than 3. */
function along(loop: XY[]) {
	return loop.flatMap(([ax, ay], i) => {
		const [bx, by] = loop[(i + 1) % loop.length];
		const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 3) || 1;
		return Array.from({ length: steps }, (_, k): XY => [ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps]);
	});
}
/** His head is traced in whole numbers. His skis are written in another way, and they are at his feet. */
const traced = new Map<string, XY[]>();
function head(line: string) {
	if (!traced.has(line)) traced.set(line, /^M-?\d+ ?-?\d+l/.test(line) ? corners(line).flat().map(([x, y]): XY => [x * 20, y * 20]) : []);
	return traced.get(line)!;
}
/** The edge of all that is painted of him, and how far the pen reaches over it. */
const edges = new WeakMap<Paper, [x: number, y: number, over: number][]>();
function edge(paper: Paper) {
	if (!edges.has(paper))
		edges.set(paper, [
			...paper.shapes.flatMap(({ loops }) => loops.flatMap(along)).map(([x, y]): [number, number, number] => [x, y, 0]),
			...paper.pens.flatMap(({ loops, width }) => loops.flatMap(along).map(([x, y]): [number, number, number] => [x, y, width / 2])),
			...paper.stamps.flatMap(([line, [a, b, c, d, e, f]]) => head(line).map(([x, y]): [number, number, number] => [a * x + c * y + e, b * x + d * y + f, 0])),
		]);
	return edges.get(paper)!;
}

/** How much room is left between a word and him. Below 0 it is written over him. */
export function apart({ txt, x, y, size }: FloatText, him: Paper) {
	// a letter is up to 0.6 wide, 0.46 up and 0.51 down, with a dark line round it
	const line = Math.max(3, size / 4.5) / 2;
	const [half, up, down] = [txt.length * size * 0.3 + line, size * 0.46 + line, size * (/[gjpqy]/.test(txt) ? 0.51 : 0.31) + line];
	let least = Infinity;
	for (const [px, py, over] of edge(him)) {
		const [side, high] = [Math.abs(px - x) - half, py < y ? y - up - py : py - y - down];
		least = Math.min(least, (side > 0 && high > 0 ? Math.hypot(side, high) : Math.max(side, high)) - over);
	}
	return least;
}
