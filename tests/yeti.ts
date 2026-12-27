/** Finding our own Lofi on the stand in canvas. */
import { PARTS } from '../src/games/lofi-parts.js';
import { SHADE, SKI } from '../src/games/skier.js';
import type { Paper } from './paper.js';

type XY = [x: number, y: number];
const middle = (loop: XY[]): XY => [loop.reduce((sum, [x]) => sum + x, 0) / loop.length, loop.reduce((sum, [, y]) => sum + y, 0) / loop.length];
const SKIN = '#6298cb';
const INK = '#0c101a';
const POLE = '#98a3ab';

/** Where he is, how he holds himself, and which way he looks. Left and right are ours. Nothing if he is not there. */
export function yeti(paper: Paper) {
	const stamp = paper.stamps.find(([from]) => from === PARTS.head.ink);
	if (!stamp) return null;
	const [a, b, c, d, e, f] = stamp[1];
	const skin = paper.shapes.filter(({ color }) => color === SKIN).flatMap(({ loops }) => loops);
	// where each ski is under his foot, and which way its tip points: 0 is straight down, above 0 to the right
	const skis = paper.stamps.filter(([from]) => from === SKI).map(([, by]) => ({ at: [by[4], by[5]] as XY, points: Math.atan2(by[2], by[3]) }));
	const ink = paper.shapes.filter(({ color }) => color === INK).map(({ loops }) => loops[0]);
	const poles = paper.pens.filter(({ color, loops }) => color === POLE && loops[0].length === 2).map(({ loops }) => ({ top: loops[0][0], tip: loops[0][1] }));
	return {
		feet: [middle(skin[0]), middle(skin[1])],
		fists: [middle(skin[2]), middle(skin[3])],
		/** how his body is drawn: its outline, point by point */
		body: ink[0],
		/** his knees, when they come forward in front of him: the left one and the right one */
		knees: ink.slice(1, -2).slice(0, 2),
		head: [c * -2120 + e, d * -2120 + f] as XY,
		way: Math.sign(a * d - b * c),
		/** above 0 his head leans to the right */
		tilt: Math.atan2(-c, d),
		skis,
		/** where the shade of each ski lies on the snow */
		shades: paper.stamps.filter(([from]) => from === SHADE).map(([, by]) => [by[4], by[5]] as XY),
		poles,
	};
}
