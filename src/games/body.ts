/**
 * The shape of his body in every drawing of him, for what he wears: the edges of his trunk, his arms and his legs, read from
 * his outline. Clothes are painted along these edges, so they fit him however he stands. The units are his own: his feet are
 * at (0, 0), up is negative, and left and right are ours.
 */
export type XY = readonly [x: number, y: number];
export type Side = 0 | 1;

/** A part of him, from where it starts to where it ends: its edge in the shade and its edge in the light, in the same number of steps. */
export interface Tube {
	dark: readonly XY[];
	light: readonly XY[];
}
export interface Shoe<P = XY> {
	/** its outline, from one corner of its shaft down round the toes and up to the other */
	shape: readonly P[];
	/** between which of those points its sole is */
	sole: readonly [from: number, to: number];
	/** which of those points is the tip of his toes */
	toe: number;
	/** the line its laces are on, from the top down */
	laces: readonly P[];
	/** the strap of his slides over his bare foot: its edge toward his toes, and its edge toward his ankle, both from the light to the shade */
	strap: readonly [toes: readonly P[], ankle: readonly P[]];
	/** the line the flat sole of his slides is on, from one side of his foot to the other */
	bed: readonly P[];
}
/** The same shoe with all its points somewhere else. */
export const shoeAt = <P, Q>(shoe: Shoe<P>, to: (p: P) => Q): Shoe<Q> => ({
	...shoe,
	shape: shoe.shape.map(to),
	laces: shoe.laces.map(to),
	strap: [shoe.strap[0].map(to), shoe.strap[1].map(to)],
	bed: shoe.bed.map(to),
});
/** What a mitten has to go round: the middle of his hand, and how far it reaches from there to the side and up. */
export type Hand = readonly [x: number, y: number, rx: number, ry: number];
/** Where something that keeps its shape sits on him: x, y, how far it is turned and how big it is, below 0 when he looks left. */
export type Place = readonly [x: number, y: number, turn: number, size: number];
export type Fit = Record<'head' | 'brow' | 'eyes' | 'ear' | 'neck' | 'back' | 'hips', Place>;

export interface Body {
	/** from his shoulders to below his hips */
	trunk: Tube;
	/** the left one and the right one, from his neck to his wrist */
	arms: readonly [Tube, Tube];
	/** how far along each edge of an arm the outline of a sleeve starts. Before that it lies on his trunk. */
	pits: readonly [readonly [dark: number, light: number], readonly [dark: number, light: number]];
	/** the left one and the right one, from his waist to his ankle */
	legs: readonly [Tube, Tube];
	/** A leg he has up in front of him. His pants start on his trunk then, this far down it. `lap` is true when a swim ring lies on it, and not behind it. */
	raised?: { leg: Side; waist: number; lap?: boolean };
	shoes: readonly [Shoe, Shoe];
	hands: readonly [Hand, Hand];
	fit: Fit;
}

/** A spot on an edge. A third number says how far along it is, from 0 to 1, where its length alone does not tell. */
type Spot = readonly [x: number, y: number, v?: number];
const STEPS = 16;

/** A smooth line through some spots, as points that are equally far along it. */
export function evenly(spots: readonly Spot[]): XY[] {
	const fine: { p: XY; far: number }[] = [];
	const pins: { far: number; v: number }[] = [];
	for (let i = 0; i < spots.length; i++) {
		const [o, a, b, e] = [spots[i - 1] ?? spots[i], spots[i], spots[i + 1] ?? spots[i], spots[i + 2] ?? spots[i + 1] ?? spots[i]];
		const last = i === spots.length - 1;
		for (let k = 0; k < (last ? 1 : 8); k++) {
			const t = k / 8;
			const on = (j: 0 | 1) => a[j] + 0.5 * t * (b[j] - o[j] + t * (2 * o[j] - 5 * a[j] + 4 * b[j] - e[j] + t * (3 * (a[j] - b[j]) + e[j] - o[j])));
			const p: XY = [on(0), on(1)];
			const before = fine.at(-1);
			fine.push({ p, far: before ? before.far + Math.hypot(p[0] - before.p[0], p[1] - before.p[1]) : 0 });
			const v = a[2] ?? (i ? (last ? 1 : undefined) : 0);
			if (!k && v !== undefined) pins.push({ far: fine.at(-1)!.far, v });
		}
	}
	return Array.from({ length: STEPS + 1 }, (_, i) => {
		const v = i / STEPS;
		const pin = Math.max(1, pins.findIndex((q, j) => j && q.v >= v - 1e-9));
		const [from, to] = [pins[pin - 1], pins[pin]];
		const far = from.far + ((to.far - from.far) * (v - from.v)) / (to.v - from.v);
		const next = Math.max(1, fine.findIndex((q) => q.far >= far - 1e-9));
		const [a, b] = [fine[next - 1], fine[next]];
		const k = (far - a.far) / (b.far - a.far || 1);
		return [a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k] as const;
	});
}
/** A point of an edge. Before its start and past its end it goes straight on. */
function along(edge: readonly XY[], v: number): XY {
	const far = v * (edge.length - 1);
	const i = Math.min(edge.length - 2, Math.max(0, Math.floor(far)));
	const [a, b] = [edge[i], edge[i + 1]];
	return [a[0] + (b[0] - a[0]) * (far - i), a[1] + (b[1] - a[1]) * (far - i)];
}
/** A point of a part of him: `u` goes across it from the shade to the light, `v` along it from its start to its end. */
export function at(t: Tube, u: number, v: number): XY {
	const [a, b] = [along(t.dark, v), along(t.light, v)];
	return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
}
/** The line along a part of him from v0 to v1, forward or back. */
export function run(t: Tube, u: number, v0: number, v1: number): XY[] {
	const n = t.dark.length - 1;
	const [from, to] = [Math.min(v0, v1), Math.max(v0, v1)];
	const line = [from];
	for (let i = 0; i <= n; i++) if (i / n > from + 0.01 && i / n < to - 0.01) line.push(i / n);
	line.push(to);
	return (v0 > v1 ? line.reverse() : line).map((v) => at(t, u, v));
}

const mirror = ([x, y]: XY): XY => [-x, y];
const tube = (dark: readonly Spot[], light: readonly Spot[]): Tube => ({ dark: evenly(dark), light: evenly(light) });

/** Our own Lofi as he was traced: his left side, and its mirror. lofi-figure.ts moves these points with his bones. */
export const SELF = (() => {
	const side = evenly([[-12, -97.4], [-11, -91], [-10.8, -85], [-12.6, -78], [-13.4, -70], [-12.9, -62], [-13.8, -56], [-14.4, -50]]);
	const arm = {
		out: evenly([[-11.5, -98.2], [-15.5, -96.8], [-19.8, -93.6], [-22.4, -88.5], [-25, -82.6], [-27, -75], [-27, -69], [-26.3, -62], [-26, -58.6]]),
		in: evenly([[-9.5, -95], [-9.8, -90], [-10.8, -85], [-13.4, -78], [-15.2, -73], [-15.4, -68], [-15.6, -64], [-14.6, -61], [-14.2, -59.6]]),
	};
	const leg = {
		out: evenly([[-12.9, -62], [-13.6, -57], [-14.4, -50], [-15.6, -44], [-17, -36], [-18.5, -28], [-19.6, -20], [-20.6, -12]]),
		in: evenly([[0, -62], [0, -55], [0, -47.5], [-1.5, -41], [-3.1, -35], [-4.4, -28], [-5.9, -20], [-7.3, -13], [-8, -9.5]]),
	};
	const shoe: Shoe = {
		shape: [[-21.6, -18], [-21.6, -10], [-22, -5], [-24.4, -3.2], [-25.6, -0.4], [-24, 2.2], [-16.6, 2.8], [-9.4, 2.2], [-7.6, 0], [-8, -4], [-8, -9], [-6.8, -18]],
		sole: [4, 8],
		toe: 6,
		laces: [[-14, -16], [-14.9, -10], [-16.4, -4.4]],
		strap: [[[-8.4, -1], [-16.2, -3.7], [-24.2, -1.2]], [[-8.9, -5.8], [-15.4, -7.7], [-21.4, -6]]],
		bed: [[-24.9, -0.2], [-24.3, 1.9], [-16.6, 3], [-9, 2.2], [-8, 0]],
	};
	const flip = (edge: readonly XY[]) => edge.map(mirror);
	// his other foot in a mirror: the left side of that one comes first too, and its shade is on the left
	const other = shoeAt(shoe, mirror);
	const last = shoe.shape.length - 1;
	return {
		trunk: { dark: side, light: flip(side) },
		arms: [{ dark: arm.out, light: arm.in }, { dark: flip(arm.in), light: flip(arm.out) }],
		pits: [[0, 0.27], [0.27, 0]],
		legs: [{ dark: leg.out, light: leg.in }, { dark: flip(leg.in), light: flip(leg.out) }],
		shoes: [
			shoe,
			{
				...other,
				shape: [...other.shape].reverse(),
				sole: [last - shoe.sole[1], last - shoe.sole[0]],
				toe: last - shoe.toe,
				strap: [[...other.strap[0]].reverse(), [...other.strap[1]].reverse()],
			},
		],
		hands: [[-18.5, -55.5, 5.7, 5.4], [18.5, -55.5, 5.7, 5.4]],
	} as const satisfies Omit<Body, 'fit'>;
})();

/** The official drawings, and the official picture of him with the Sui flag, a foot up on the ice. */
export type Still = 'stand' | 'up';
const BODIES: Record<Still | 'flag', () => Body> = {
	stand: () => ({
		trunk: tube(
			[[-12, -97.4], [-11, -91], [-10.8, -85], [-12.6, -78], [-13.2, -70], [-12.7, -62], [-13.6, -56], [-14.4, -50]],
			[[9, -96.5], [11.5, -91], [12.4, -86], [12.8, -81], [12.4, -74], [11.8, -69], [12, -63.5], [12.6, -58], [13.8, -53], [14.2, -50]],
		),
		arms: [
			tube(
				[[-11.5, -98.2], [-15.5, -96.8], [-19.8, -93.6], [-22.4, -88.5], [-25, -82.6], [-27, -75], [-27, -69], [-26.3, -62], [-26, -58.6]],
				[[-9.5, -95], [-9.8, -90], [-10.8, -85], [-13.4, -78], [-15, -73], [-15.2, -68], [-15.2, -64], [-14.4, -61], [-14, -59.6]],
			),
			tube(
				[[10, -95], [11.4, -90], [12.4, -86], [12.2, -80], [12, -74], [11.7, -70.5], [12.8, -67], [14.6, -63], [16.2, -60.5], [17.4, -57.5], [18.4, -55.6]],
				[[8, -97.4], [12.4, -95.6], [15.4, -92.8], [17.2, -89.6], [18.4, -86], [19.8, -82], [21.2, -78], [23, -73.4], [24.8, -69], [26.4, -64.6], [28.4, -60.4], [28.2, -58]],
			),
		],
		pits: [[0, 0.27], [0.22, 0]],
		legs: [
			tube(
				[[-12.7, -62], [-13.4, -57], [-14.4, -50], [-15.9, -44], [-17.2, -36], [-18.5, -28], [-19.7, -20], [-20.8, -12]],
				[[0, -62], [0.2, -55], [0.3, -47.5], [-1, -41], [-2.4, -35], [-3.6, -28], [-5, -20], [-6.4, -13], [-7.4, -9.5]],
			),
			tube(
				[[0, -62], [0.2, -55], [0.4, -47.7], [1.2, -42], [2.2, -36], [3.2, -31], [3.8, -25], [4.7, -19], [5.4, -13], [5.4, -9]],
				[[12.2, -62], [13.4, -57], [14.4, -50], [15.8, -45], [16.6, -40], [17.2, -36], [17.6, -30], [18.2, -25.5], [18.2, -20], [18.6, -16], [19, -13], [19.6, -10]],
			),
		],
		shoes: [
			SELF.shoes[0],
			{
				shape: [[4.2, -18], [5, -10], [6, -5.4], [7, -3.4], [12.4, -1.8], [17.6, 0.2], [22.4, -1.2], [26.2, -3.8], [26.6, -6.8], [24.4, -9], [20.4, -10.2], [19.2, -13], [18.8, -18]],
				sole: [2, 8],
				toe: 8,
				laces: [[15.4, -16], [16.4, -11.4], [20.4, -7.8]],
				strap: [[[20, -9.9], [17.6, -6], [15, -2.4]], [[15.2, -11.8], [12.4, -7.6], [9.8, -4.6]]],
				bed: [[6.8, -6.6], [7.6, -4.2], [12, -2.2], [17.4, -0.2], [22, -1.6], [25.4, -4], [26, -6]],
			},
		],
		hands: [[-18.5, -55.5, 5.7, 5.4], [24.2, -54.3, 6, 5.5]],
		fit: { head: [0, -106, 0, 0.62], brow: [2.2, -111.4, 0, 1], eyes: [3.3, -108.2, 0, 1], ear: [-6.1, -109.2, 0, 1], neck: [0.5, -92.5, 0, 0.62], back: [0, -92, 0, 1.12], hips: [0, -55.5, 0, 1] },
	}),
	up: () => ({
		trunk: tube(
			[[-11, -101], [-14.6, -94], [-16.9, -88.5], [-16.8, -83], [-15.4, -78], [-13.9, -72], [-13, -67], [-14.6, -61], [-15.6, -56], [-16.3, -50]],
			[[9, -101.8], [13.4, -94], [16.3, -88], [16.4, -83], [15.4, -78], [14.1, -72], [12.9, -66.5], [14.4, -61], [15.5, -56.5], [16.4, -50]],
		),
		arms: [
			tube(
				[[-10, -84.6], [-16.8, -88.5], [-20.5, -91], [-24, -94.6], [-28.6, -99.8], [-29.9, -103.5], [-28.8, -107], [-27.5, -111], [-25, -114], [-22, -119.6], [-19.5, -124.3], [-17.4, -126]],
				[[-6, -97], [-11, -101], [-13.5, -101.4], [-17.4, -104.6], [-16, -109], [-14.3, -114], [-12.4, -118], [-12.2, -121.5], [-11.8, -124]],
			),
			tube(
				[[4, -97], [9, -101.8], [12.4, -102], [15.8, -104.8], [18, -106.8], [16.6, -109.6], [14.8, -114], [12.8, -118.5], [12, -122], [11.7, -125]],
				[[9.6, -84], [16.2, -88], [20, -91.5], [22.6, -94.5], [25.8, -97], [29.6, -102], [30.6, -105.6], [29.6, -109.6], [27.4, -113.5], [25.4, -116.4], [23, -120], [20.4, -124.5], [17.8, -127]],
			),
		],
		pits: [[0.14, 0.18], [0.18, 0.13]],
		legs: [
			tube(
				[[-12.9, -66], [-14.6, -61], [-15.6, -57], [-16.4, -50], [-16.5, -43], [-16.6, -37], [-16.1, -30], [-15.5, -24], [-14.7, -18], [-13.9, -12], [-13.4, -7]],
				[[0, -66], [0, -58], [0, -52], [-1, -47.5], [-2.4, -43], [-3.4, -37], [-4.1, -31], [-3.9, -25], [-3.9, -19], [-3.7, -13], [-3.2, -8]],
			),
			tube(
				[[0, -66], [0, -58], [0.2, -52], [0.8, -46], [2, -41], [3, -36], [3.1, -30], [2.9, -25], [3.2, -19], [3.4, -14], [2.4, -9]],
				[[12.8, -66], [14.4, -61], [15.6, -57], [16.4, -50], [16, -45], [16.3, -38], [15.9, -32], [15, -27], [14.7, -22], [14, -17], [13.5, -12], [12.9, -6.5]],
			),
		],
		shoes: [
			{
				shape: [[-15.2, -15.5], [-14.2, -8.4], [-16, -5.8], [-20, -4.6], [-23.2, -3.4], [-24, -0.8], [-22, 1.8], [-15.4, 2.8], [-9, 1.8], [-3.2, 1.4], [-1.4, -1.2], [-2.2, -8], [-2.6, -15.5]],
				sole: [5, 10],
				toe: 5,
				laces: [[-11.4, -13.6], [-12, -8.4], [-16.6, -3.6]],
				strap: [[[-17, -3.9], [-16.6, -1.4], [-15, 1.6]], [[-12, -7], [-10.4, -3.2], [-8.4, 0.6]]],
				bed: [[-1.8, -2.4], [-2.4, 0.2], [-8.6, 1.3], [-15.4, 2.6], [-21.4, 1.9], [-23.6, -0.6]],
			},
			{
				shape: [[2, -15.5], [1.6, -8], [0.8, -2], [2, 0.8], [8, 1.6], [16.8, 3.2], [22.6, 2], [24.8, -0.8], [23.6, -4], [17.8, -4.8], [14.6, -6.8], [13.8, -9.4], [14.6, -15.5]],
				sole: [2, 7],
				toe: 7,
				laces: [[11, -13.6], [11.4, -8.4], [16.4, -3.6]],
				strap: [[[16.4, -4.1], [16.4, -1.4], [15, 1.8]], [[11.2, -7], [9.6, -3], [7.8, 0.5]]],
				bed: [[1.1, -2.8], [1.9, 0.2], [9, 1.3], [17, 3], [22.4, 1.9], [24.2, -0.6]],
			},
		],
		hands: [[-11.6, -128.4, 6.2, 5.8], [11.3, -130.4, 6, 6.8]],
		fit: { head: [-1, -109, 0, 0.6], brow: [1.1, -114.5, 0, 1.13], eyes: [2.2, -110.8, 0, 1.08], ear: [-8.8, -109.8, 0, 1.08], neck: [0, -95.5, 0, 0.62], back: [0, -92, 0, 1.12], hips: [-0.1, -59, 0, 1.06] },
	}),
	flag: () => ({
		trunk: tube(
			[[-10.8, -95.1], [-12.1, -89.2], [-13, -83.6], [-13, -79.1, 0.42], [-12.1, -76.4], [-12.8, -73.7], [-12.6, -69.7], [-12.4, -66.3], [-11.9, -63.4, 1]],
			[[12.1, -94.2], [12.6, -89.9], [12.1, -85.4], [11.5, -81.3], [11, -78, 0.42], [9.9, -75.1], [10.1, -72.4], [9.4, -70.3], [10.8, -67.2], [12.6, -62.9], [14.4, -57.3], [15.3, -52.8], [14.8, -48.3, 1]],
		),
		arms: [
			tube(
				[[-8.1, -85.8], [-11, -82.9], [-13, -78.9], [-14.8, -78], [-17.5, -76.2], [-20.2, -76.4], [-22.9, -75.5], [-25.6, -76.6], [-27.9, -77.8], [-30.6, -78.7], [-32.6, -79.8], [-34.6, -81.3], [-36.2, -83.4], [-37.6, -85.5]],
				[[-5.4, -93], [-10.8, -95.1], [-13.9, -95.1], [-17.1, -94.2], [-21.1, -92.1], [-25.2, -91], [-27.4, -92.4], [-30.1, -94.4], [-32.8, -96.4], [-35.1, -98], [-36.7, -99.7]],
			),
			tube(
				[[8.5, -91.7], [12.6, -94.2], [16.6, -93.9], [19.8, -90.8], [21.3, -88.3], [22.7, -86.1], [25.4, -83.1], [27.6, -80], [30.1, -77.3], [30.6, -72.8, 0.62], [30.3, -69], [28.8, -66.7], [27.2, -64.3], [24.5, -63.1], [23.8, -61.6], [21.6, -60.7], [20.2, -59.1]],
				[[9.4, -87.6], [11, -81.3], [11.5, -78.2], [13.9, -75.7], [15.5, -73.5], [17.1, -71.9, 0.62], [16, -70.1], [14.6, -68.1], [15.5, -67.2]],
			),
		],
		pits: [[0.22, 0.165], [0.085, 0.22]],
		legs: [
			tube(
				[[-15.7, -50.3], [-15.4, -48.1, 0.55], [-15.3, -45.4], [-16.6, -43.1], [-16.2, -40.9], [-16, -38.7], [-16.6, -36], [-16.4, -33.3], [-15.6, -30.3]],
				[[-8.5, -62], [-11.2, -64.4], [-13.9, -66.2], [-17.1, -67.8], [-21.1, -69], [-24.7, -68.1], [-27, -66.5], [-29.4, -63.8], [-30.8, -60.2], [-31.2, -56.2, 0.55], [-32.1, -52.1], [-31.7, -48.5], [-31.5, -44.9], [-31.9, -41.6], [-32.4, -38.7], [-32.6, -36], [-32.7, -32.8]],
			),
			tube(
				[[-10.6, -64.7], [-9, -61.6], [-12.6, -55.7], [-15.5, -49.7], [-10.8, -47.2], [-6.7, -45.4], [-2.7, -43.9], [-1.5, -42], [-2.2, -38.7, 0.42], [-2.1, -33.7], [-1.9, -28.8], [-1.7, -23.6], [-1.3, -18.9], [-0.2, -13.9], [2, -10.3], [4, -7.6]],
				[[13, -61.6], [14.4, -57.1], [15.3, -52.8], [14.8, -48.3], [14.7, -43.8], [14.8, -39.8, 0.42], [14.8, -31.5], [14.6, -24.7], [14.8, -19.1], [15.3, -13.9], [15.5, -8.1]],
			),
		],
		raised: { leg: 0, waist: 0.72, lap: true },
		shoes: [
			{
				shape: [[-32.8, -38.2], [-32.6, -34.6], [-34.6, -33.5], [-38.2, -32.8], [-40.4, -31.9], [-41.1, -30.1], [-40.4, -28.5], [-34.2, -27.4], [-25.2, -26.5], [-17.1, -26.3], [-14.6, -27.4], [-14.7, -30.3], [-14.9, -34.2], [-15.5, -38.2]],
				sole: [6, 10],
				toe: 5,
				laces: [[-27, -36.4], [-28.8, -33.7], [-33.7, -31.5]],
				strap: [[[-26.6, -32.6], [-27.4, -29.8], [-25.8, -26.9]], [[-20.6, -31], [-20.8, -28.8], [-19.6, -26.4]]],
				bed: [[-15, -28.6], [-15.6, -26.1], [-24, -25.9], [-31, -26.6], [-38.6, -28], [-41.2, -29.6]],
			},
			{
				shape: [[3.1, -13.9], [3.6, -9], [4, -6.1], [5.4, -2.5], [7.6, 0], [11.2, 1.1], [15.3, 0.2], [18.9, -0.9], [21.3, -2.5], [20.7, -4.5], [18.4, -5.6], [16.2, -7.4], [15.5, -9.9], [15.5, -13.9]],
				sole: [3, 8],
				toe: 8,
				laces: [[10.3, -12.6], [10.8, -8.5], [14.4, -4]],
				strap: [[[18.2, -5.6], [13.6, -4.2], [8.6, -0.4]], [[14, -9], [8.6, -7.4], [4.4, -5.4]]],
				bed: [[3.2, -6.8], [5, -2.4], [8.2, 0.2], [11.6, 1.8], [16.4, 1], [20.2, -0.6], [22.2, -2.8]],
			},
		],
		hands: [[-42.8, -97.6, 7.4, 9], [13, -61.6, 7.4, 6.6]],
		fit: { head: [0.9, -106.5, 0, -0.62], brow: [-2.2, -112.1, 0, -1.12], eyes: [-4.5, -107.2, 0, -1.12], ear: [9.6, -105.3, 0, -1.12], neck: [0.2, -90.3, -0.06, -0.68], back: [0, -92.6, 0, -1.12], hips: [-1.3, -72.4, 0.16, -0.95] },
	}),
};
const known: Partial<Record<Still | 'flag', Body>> = {};
export const bodyOf = (pose: Still | 'flag'): Body => (known[pose] ??= BODIES[pose]());
