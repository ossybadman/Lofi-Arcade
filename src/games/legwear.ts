/** What Lofi wears on his legs and his feet. It is painted along the edges of his body, so it moves and bends the way he does. */
import { at, evenly, run, type Shoe, type Side, type Tube, type XY } from './body';
import { band, BLUE, cloth, corners, CREAM, crossing, DARK, dot, draw, fill, GOLD, KNIT, LEATHER, NAVY, through, WHITE, type C, type Colors } from './cloth';
import { COLORS } from './draw';
import type { Legs, Wearer } from './wearer';

export const PANTS: Colors = ['#9b6427', '#754919'];
export const DENIM: Colors = ['#4a78bd', '#345a96'];
export const STITCH = '#c3d7f2';
export const CORAL: Colors = ['#ff7a59', '#dc5132'];

/** The cloth of his pants, down to `end` on his legs. */
function trousers(c: C, { body, line }: Wearer, sides: readonly Side[], end: number, [color, dark]: Colors, inside?: () => void) {
	const { legs, raised, trunk } = body;
	// with a leg up in front of him, his pants begin on his trunk behind it
	const waist = raised && !sides.includes(raised.leg) ? raised.waist : undefined;
	cloth(c, line, color, () => {
		if (waist) band(c, trunk, waist, 1);
		for (const side of sides) band(c, legs[side], 0, end, { bow: [0, 1] });
	}, () => {
		fill(c, dark, () => {
			if (waist) band(c, trunk, waist, 1, { u: [-0.4, 0.3] });
			// on a bent leg there is no room past its inner side
			for (const side of sides) band(c, legs[side], -0.1, end + 0.1, { u: [side === raised?.leg ? 0 : -0.5, 0.28] });
		});
		if (sides.length > 1) draw(c, dark, 1, () => through(c, run(legs[0], 1, 0, 0.27), true));
		inside?.();
	});
}
/** A band round the end of each leg of his pants. */
export const turnUp = (color: string, from: number, to: number): Legs => (c, { body, line }, sides) => {
	for (const side of sides) cloth(c, line, color, () => band(c, body.legs[side], from, to, { u: [-0.06, 1.06], bow: [0.8, 1.2] }));
};
export const drawPants: Legs = (c, him, sides) =>
	trousers(c, him, sides, 0.9, PANTS, () => {
		// snow sticks to them
		const flakes: [Side, number, number, number][] = [[0, 0.6, 0.5, 1.1], [0, 0.74, 0.56, 0.7], [0, 0.58, 0.63, 1.3], [0, 0.72, 0.76, 0.8], [1, 0.76, 0.44, 0.8], [1, 0.82, 0.58, 1.2], [1, 0.64, 0.66, 0.8], [1, 0.8, 0.78, 1.1]];
		for (const [side, u, v, r] of flakes) if (sides.includes(side)) dot(c, at(him.body.legs[side], u, v), r, '#ffffff');
	});
export const drawOveralls: Legs = (c, him, sides) =>
	trousers(c, him, sides, 0.9, DENIM, () => draw(c, STITCH, 0.8, () => {
		for (const side of sides) {
			if (side === him.body.raised?.leg) continue;
			const leg = him.body.legs[side];
			const out = (u: number, v: number) => at(leg, side ? 1 - u : u, v);
			through(c, [out(0.62, 0.02), out(0.5, 0.12), out(0.04, 0.17)], true);
		}
	}));
/** The front of the overalls on his chest, with two straps over his shoulders. */
export function drawBib(c: C, { body: { trunk }, line, empty }: Wearer) {
	const straps = () => {
		for (const u of [0.24, 0.76]) through(c, [at(trunk, u, 0.44), at(trunk, u + (u - 0.5) * 0.1, 0.2), at(trunk, u + (u - 0.5) * 0.16, empty ? -0.02 : -0.12)], true);
	};
	draw(c, COLORS.outline, 3 + line * 2, straps);
	draw(c, DENIM[0], 3, straps);
	cloth(c, line, DENIM[0], () => band(c, trunk, 0.42, 1, { u: [0.19, 0.81], bow: [0.6, 0] }), () => {
		fill(c, DENIM[1], () => band(c, trunk, 0.36, 1, { u: [0, 0.3] }));
		draw(c, STITCH, 0.8, () => {
			band(c, trunk, 0.52, 0.68, { u: [0.36, 0.64], bow: [0, 1] });
			crossing(c, trunk, 0.19, 0.81, 0.455, 0.6);
		});
	});
	for (const u of [0.24, 0.76]) dot(c, at(trunk, u, 0.45), 1.3, GOLD[0], 0.8);
}
export const drawShorts: Legs = (c, him, sides) => {
	const { legs, raised } = him.body;
	trousers(c, him, sides, 0.42, CORAL, () => {
		for (const side of sides) {
			// the stripe is on the outer side of his leg, which looks at us when it is up in front of him
			fill(c, WHITE, () => band(c, legs[side], -0.1, 0.5, { u: raised?.leg === side ? [0.44, 0.58] : side ? [0.76, 0.88] : [0.12, 0.24] }));
			fill(c, WHITE, () => band(c, legs[side], 0.37, 0.5, { bow: [1, 1] }));
			fill(c, CORAL[1], () => band(c, legs[side], -0.1, 0.05));
		}
	});
	if (sides.length < 2) return;
	const [x, y] = at(legs[0], 1, 0.045);
	const bow = () => {
		corners(c, [[x - 0.2, y], [x - 2, y + 5]]);
		corners(c, [[x + 0.2, y], [x + 1.6, y + 4.4]]);
	};
	draw(c, COLORS.outline, 1.8, bow);
	draw(c, WHITE, 0.9, bow);
	dot(c, [x, y], 1.1, WHITE, 0.7);
};
/** Navy track pants with two white stripes down each side. */
export const drawTrack: Legs = (c, him, sides) =>
	trousers(c, him, sides, 0.9, NAVY, () => {
		const { legs, raised } = him.body;
		for (const side of sides) for (const from of [0.09, 0.2]) {
			// on the leg he has up in front of him, its outer side looks at us
			const u = from + (raised?.leg === side ? 0.32 : 0);
			fill(c, WHITE, () => band(c, legs[side], -0.1, 1.1, { u: side ? [1 - u - 0.06, 1 - u] : [u, u + 0.06] }));
		}
	});

/** One of his feet in a shoe, from his ankle to the tip of his toes. */
const footOf = ({ shape, toe }: Shoe): Tube => ({ dark: evenly(shape.slice(0, toe + 1)), light: evenly(shape.slice(toe).reverse()) });
/** Short lines across the top of a shoe, `k` of the way down its laces. */
function lace(c: C, { laces }: Shoe, k: number, half: number, color: string) {
	const j = k * (laces.length - 1);
	const [p, q] = [laces[Math.floor(j)], laces[Math.ceil(j)]];
	const [x, y] = [p[0] + (q[0] - p[0]) * (j % 1), p[1] + (q[1] - p[1]) * (j % 1)];
	const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
	const far = Math.hypot(dx, dy) || 1;
	const line = () => corners(c, [[x + (dy / far) * half, y - (dx / far) * half], [x - (dy / far) * half, y + (dx / far) * half]]);
	draw(c, COLORS.outline, 2, line);
	draw(c, color, 1.1, line);
}
/** White slides: a flat sole, and one strap over the middle of his foot. His toes look out. */
export const drawSlides: Legs = (c, { body, line }, sides) => {
	for (const side of sides) {
		const { strap, bed } = body.shoes[side];
		const bottom = () => through(c, bed, true);
		draw(c, COLORS.outline, 2.6 + line * 2, bottom);
		draw(c, NAVY[0], 2.6, bottom);
		const over: Tube = { dark: evenly(strap[0]), light: evenly(strap[1]) };
		cloth(c, line, WHITE, () => band(c, over, 0, 1), () => {
			fill(c, KNIT, () => band(c, over, 0.74, 1.1, { u: [-0.2, 1.2] }));
			draw(c, BLUE[0], 1.3, () => through(c, run(over, 0.5, 0, 1), true));
		});
	}
};
/** Low canvas sneakers with white toes and a white sole. */
export const drawSneakers: Legs = (c, { body, line }, sides) => {
	for (const side of sides) {
		const shoe = body.shoes[side], foot = footOf(shoe);
		const bottom = shoe.shape.slice(shoe.sole[0], shoe.sole[1] + 1);
		cloth(c, line, CORAL[0], () => band(c, foot, 0.2, 1, { bow: [1, 0] }), () => {
			fill(c, CORAL[1], () => band(c, foot, 0, 1, { u: [-0.4, 0.24] }));
			cloth(c, line * 0.45, WHITE, () => band(c, foot, 0.78, 1, { bow: [-1.4, 0] }));
			draw(c, COLORS.outline, 4.6 + line, () => through(c, bottom, true));
			draw(c, WHITE, 4.6, () => through(c, bottom, true));
		});
		for (const k of [0.36, 0.58, 0.8]) lace(c, shoe, k, 2.2, WHITE);
	}
};
/** Brown leather boots with a warm lining. */
export const drawBoots: Legs = (c, { body, line }, sides) => {
	for (const side of sides) {
		const { shape, sole } = body.shoes[side];
		const [a, b] = [shape[0], shape.at(-1)!];
		const inner = shape.slice(sole[0], sole[1] + 1);
		const middle = inner.reduce((sum, [, y]) => sum + y, 0) / inner.length;
		cloth(c, line, LEATHER[0], () => (through(c, shape, true), c.closePath()), () => {
			// the side in the shade
			fill(c, LEATHER[1], () => corners(c, [[a[0] - 6, a[1]], [a[0] + (b[0] - a[0]) * 0.26, a[1]], [shape[1][0] + 4.4, middle - 4], [shape[1][0] + 3, middle + 9], [a[0] - 14, middle + 9]]));
			draw(c, DARK, 4.6, () => through(c, inner, true));
			draw(c, COLORS.outline, 0.8, () => through(c, inner.map(([x, y]): XY => [x, y - 2.6]), true));
		});
		for (const k of [0.34, 0.61, 0.88]) lace(c, body.shoes[side], k, 2.4, '#ffcf5c');
		// the lining looks out at the top
		const [nx, ny] = [b[0] - a[0], b[1] - a[1]];
		const lining = () => corners(c, [[a[0] - nx * 0.03, a[1] - ny * 0.03 + 1], [b[0] + nx * 0.03, b[1] + ny * 0.03 + 1]]);
		draw(c, COLORS.outline, 3.6 + line * 2, lining);
		draw(c, CREAM[0], 3.6, lining);
	}
};
