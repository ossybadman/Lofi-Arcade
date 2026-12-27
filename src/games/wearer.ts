/** Him, as his clothes see him: what they are painted along, and where what keeps its shape goes. */
import { at, type Body, type Fit, type Side, type XY } from './body';
import { withPen, type C, type Colors } from './cloth';

/** Him, for what he wears. */
export interface Wearer {
	body: Body;
	/** how wide an outline is at his size, in his own units */
	line: number;
	/** how many times as wide the outlines of hats and other things that keep their shape are, when his own are finer than theirs */
	pen?: number;
	/** the time, for cloth that sways */
	t?: number;
	/** how tall he is from his feet to his shoulders, for what hangs down his back: 1 when he stands, and less when he goes low */
	tall?: number;
	/** paints one of his hands in another color */
	hand?: (side: Side, color: string, dark: string) => void;
	/** how far his knees are up in front of his belly, from 0 to 1 */
	up?: number;
	/** When his knees come toward us: paints them once more in front of what he wears, in the cloth of his pants, or in his fur, which comes out of his shorts if he wears some. */
	knees?: (cloth?: Colors, short?: boolean) => void;
	/** closes a sleeve under a lifted arm */
	armpit?: (side: Side, color: string) => void;
	/** a bib covers his chest, so nothing is painted on his shirt there */
	bib?: boolean;
	/** something hangs over his chest down to here on his trunk, and what is on his shirt goes below it */
	low?: number;
	/** something goes round his hips from here on his trunk, and what is on his shirt ends above it */
	high?: number;
	/** nobody is in it: a picture of the thing alone */
	empty?: boolean;
}

/** The point of a thing, as drawn here, that goes to its place on him. */
const PIN: Record<keyof Fit, XY> = { head: [0, -96], brow: [0, 0], eyes: [0, 0], ear: [0, 0], neck: [0, -76], back: [0, -80], hips: [0, 0] };
/** Paints something that keeps its shape, with outlines as fine as his own. */
export const finely = ({ pen }: Wearer, paint: () => void) => (pen ? withPen(pen, paint) : paint());
/** Something that keeps its shape, in its place on him. */
export const pinned = (place: keyof Fit, paint: (c: C, t: number, him: Wearer) => void) => (c: C, him: Wearer) => {
	const { body, t = 0 } = him;
	const [x, y, turn, size] = body.fit[place];
	c.save();
	c.translate(x, y);
	c.rotate(turn);
	c.scale(size, Math.abs(size));
	c.translate(-PIN[place][0], -PIN[place][1]);
	finely(him, () => paint(c, t, him));
	c.restore();
};

const middle = ({ trunk }: Body) => [at(trunk, 0.5, 0), at(trunk, 0.5, 1)];
/** How long his trunk is, which is less when he bows down. */
export function longOf(body: Body) {
	const [[ax, ay], [bx, by]] = middle(body);
	return Math.hypot(bx - ax, by - ay);
}
/** How far down his trunk the height `y` of a thing is that is pinned to a place on him. */
export function levelOf(body: Body, place: keyof Fit, y: number) {
	const [px, py, turn, size] = body.fit[place];
	const down = (y - PIN[place][1]) * Math.abs(size);
	const [[ax, ay], [bx, by]] = middle(body);
	return ((px - Math.sin(turn) * down - ax) * (bx - ax) + (py + Math.cos(turn) * down - ay) * (by - ay)) / longOf(body) ** 2;
}
/** How far down his trunk his pants begin. */
export function waistOf({ trunk, legs, raised }: Body) {
	const [[x, y]] = legs[0].dark;
	const far = trunk.dark.map((p) => Math.hypot(p[0] - x, p[1] - y));
	return raised?.waist ?? far.indexOf(Math.min(...far)) / (far.length - 1);
}

export type Paint = (c: C, him: Wearer) => void;
/** On one of his arms. */
export type Limb = (c: C, him: Wearer, side: Side) => void;
/** On his legs or his feet: on both, or on the one he has up. */
export type Legs = (c: C, him: Wearer, sides: readonly Side[]) => void;

/** Where one place on him is, as a thing that is pinned to another place sees it. */
export function seenFrom({ fit }: Body, here: keyof Fit, there: keyof Fit): XY {
	const [[x, y, turn, size], [px, py]] = [fit[here], fit[there]];
	const [dx, dy, k, n] = [px - x, py - y, Math.cos(turn), Math.sin(turn)];
	return [(dx * k + dy * n) / size, (dy * k - dx * n) / Math.abs(size)];
}
