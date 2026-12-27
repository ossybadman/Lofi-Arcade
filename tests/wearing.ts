/** Looking at what Lofi wears on the stand in canvas. */
import { keepOnly, wear, type ItemId } from '../src/games/outfit.js';
import { DROPLET_D } from '../src/games/sui-coin.js';
import type { Paper } from './paper.js';

export type XY = [x: number, y: number];
export const undress = () => keepOnly(() => false);
/** Does something while he wears these and nothing else. */
export function wearing<T>(ids: ItemId[], look: () => T): T {
	undress();
	for (const id of ids) wear(id);
	const got = look();
	undress();
	return got;
}

/** Whether a point is inside a closed line. */
export const within = (loop: XY[], [x, y]: XY) =>
	loop.reduce((odd, [ax, ay], i) => {
		const [bx, by] = loop[(i + 1) % loop.length];
		return ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax) ? !odd : odd;
	}, false);
const area = (loop: XY[]) => Math.abs(loop.reduce((sum, [ax, ay], i) => sum + ax * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * ay, 0)) / 2;
/** Whether two sides of a closed line cross each other, so that a piece of it one can see is folded over. */
export function folded(loop: XY[]) {
	const turn = ([ax, ay]: XY, [bx, by]: XY, [x, y]: XY) => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
	return loop.some((a, i) => loop.some((p, j) => {
		if (j < i + 2 || (!i && j === loop.length - 1)) return false;
		const [b, q] = [loop[(i + 1) % loop.length], loop[(j + 1) % loop.length]];
		if (turn(a, b, p) * turn(a, b, q) >= 0 || turn(p, q, a) * turn(p, q, b) >= 0) return false;
		return Math.min(area(loop.slice(i + 1, j + 1)), area([...loop.slice(0, i + 1), ...loop.slice(j + 1)])) > 0.5;
	}));
}
export const wide = (points: XY[], i = 0) => Math.max(...points.map((p) => p[i])) - Math.min(...points.map((p) => p[i]));
export const loops = (paper: Paper, ...colors: string[]) => paper.shapes.filter(({ color }) => colors.includes(color as string)).flatMap((s) => s.loops as XY[][]);
/** Whether something of these colors is painted over a point. */
export const covers = (paper: Paper, spot: XY, ...colors: string[]) => loops(paper, ...colors).some((loop) => within(loop, spot));

/** The main color of each thing that is cloth. */
export const CLOTH: Partial<Record<ItemId, string>> = {
	tee: '#4da2ff', sweater: '#2f9e6b', parka: '#fdc023', hoodie: '#8fa6c4', fleece: '#f1e2c4', jersey: '#eef6ff', hoops: '#2b66e0',
	pants: '#9b6427', overalls: '#4a78bd', shorts: '#ff7a59', track: '#24345e',
};
/** The parts of each hat that hide his hair, and how much wider than his hair it may be. */
export const HATS: Partial<Record<ItemId, [colors: string[], wide: number]>> = {
	cap: [['#24345e', '#33497f'], 1.35],
	beanie: [['#3f74e8', '#f4f8ff'], 1.5],
	crown: [['#ffcf4a'], 1.5],
	helmet: [['#ff6b35'], 1.5],
	furhat: [['#8a5a2b', '#f1e2c4'], 1.5],
};
/** The top, the bottom and the sides of the drop on his T-shirt, if it is there. The medal has a drop of its own, which comes later. */
function shirtDrop(paper: Paper): XY[] {
	const drops = paper.stamps.filter(([from]) => from === DROPLET_D);
	if (loops(paper, '#ffcf4a').length) drops.pop();
	return drops.slice(0, 1).flatMap(([, [a, b, c, d, e, f]]) => ([[391, 0], [391, 1000], [40, 640], [742, 640]] as XY[]).map(([x, y]): XY => [a * x + c * y + e, b * x + d * y + f]));
}
/** How far the drop on his T-shirt is from what hangs over his chest: his medal, the button of his cape, or the strap of his backpack. Below 0 it lies under it. Nothing if there is no drop. */
export function clear(paper: Paper) {
	const [top, low] = shirtDrop(paper);
	if (!top) return undefined;
	// the lowest of the round things
	const medal = loops(paper, '#ffcf4a').map((loop): [x: number, y: number, r: number] => [Math.max(...loop.map((p) => p[0])) - wide(loop) / 2, Math.max(...loop.map((p) => p[1])) - wide(loop, 1) / 2, wide(loop) / 2]);
	const [x, y, r] = [...paper.dots, ...medal].sort((a, b) => b[1] + b[2] - a[1] - a[2])[0] ?? [0, 0, 0];
	const strap = paper.pens.find(({ color, loops }) => color === '#2b3142' && loops.length === 1 && loops[0].length === 2);
	if (!strap) return { gap: Math.hypot(top[0] - x, top[1] - y) - r, top, low };
	const [[px, py], [qx, qy]] = strap.loops[0];
	const under = ([tx, ty]: XY) => ((qx - px) * (ty - py) - (qy - py) * (tx - px)) / Math.hypot(qx - px, qy - py);
	return { gap: under(top) * Math.sign(under(low)) - strap.width / 2, top, low };
}
/** Points all along what is on his T-shirt, his hoodie or his basketball jersey, if it is there. */
export function printed(paper: Paper, shirt: 'tee' | 'hoodie' | 'hoops'): XY[] {
	if (shirt === 'tee') return shirtDrop(paper);
	// four letters in one go, or a line that is bent like a 3
	const pen = paper.pens.find(({ color, loops: [first, ...more] }) => color === '#f4f8ff' && (shirt === 'hoodie' ? more.length === 4 : !more.length && first.length > 12));
	return (pen?.loops ?? []).flat() as XY[];
}
const STRIPE = '#4da2ff';
/** The two halves of the swim ring, in the order they are painted: where in that order, and its white and its stripes. */
export function halves(paper: Paper) {
	const blue = (i: number) => paper.shapes[i]?.color === STRIPE;
	// a T-shirt has the same blue, but not twice on white
	const stripes = paper.shapes.flatMap(({ color }, i) => (color === '#ffffff' && blue(i + 1) && blue(i + 2) ? [i + 1] : []));
	if (stripes.length !== 2) throw new Error(`two stripes on each half, not ${stripes.length} halves`);
	return stripes.map((i) => ({ at: i, white: paper.shapes[i - 1].loops[0] as XY[], under: paper.shapes[i].under }));
}
