/** The picture of Lofi with his flag, cut along his ice. index.html fetches it with the page, so he never comes late. */
export const HERO_ART = '/art/lofi-hero.webp';

/** The ice around him: none on the menu, whole after a lost run, and breaking when he is set free. */
export type Ice = 'none' | 'whole' | 'breaking';

/** Which Lofi stands beside the words. A new best sets him free and he lifts the Sui coin; any other run ends with him in the ice. */
export function heroOn(screen: 'menu' | 'over' | 'leaving', newBest: boolean): { coin: boolean; ice: Ice } {
	const coin = newBest && screen !== 'menu';
	return { coin, ice: coin || screen === 'menu' ? 'none' : screen === 'over' ? 'whole' : 'breaking' };
}

type Pt = readonly [number, number];

// the corners of the block, in the units of the drawing (he is 658 tall): round the outside, then the front face
const A: Pt = [-16, 652], B: Pt = [-40, 450], C: Pt = [-26, 150], D: Pt = [26, 16], E: Pt = [150, -34];
const F: Pt = [322, -40], G: Pt = [436, 14], H: Pt = [468, 176], I: Pt = [456, 470], J: Pt = [440, 652];
const a: Pt = [58, 652], b: Pt = [34, 470], c: Pt = [44, 158], d: Pt = [128, 62];
const f: Pt = [338, 56], g: Pt = [392, 168], h: Pt = [398, 470], j: Pt = [366, 652];

export const FRONT = [b, c, d, f, g, h, j, a];
export const FACES: [corners: Pt[], color: string][] = [
	[FRONT, 'rgba(150,214,246,.3)'],
	[[C, D, E, d, c], 'rgba(190,230,250,.72)'],
	[[E, F, f, d], 'rgba(226,245,254,.82)'],
	[[F, G, H, g, f], 'rgba(150,206,236,.74)'],
	[[H, I, h, g], 'rgba(98,168,212,.66)'],
	[[I, J, j, h], 'rgba(78,148,196,.68)'],
	[[C, c, b, B], 'rgba(126,192,228,.64)'],
	[[B, b, a, A], 'rgba(98,168,212,.66)'],
];
export const SEAMS: Pt[][] = [[C, c, d, f, g, H], [E, d], [F, f], [c, b, a], [B, b], [g, h, j], [I, h]];
export const SHINE: Pt[][] = [
	[[10, 514], [262, 40], [318, 40], [10, 618]],
	[[236, 660], [420, 306], [420, 360], [264, 660]],
	[[10, 646], [336, 40], [350, 40], [10, 676]],
];
/** A crack is already running: one more push and he is free. */
export const CRACK: Pt[][] = [
	[[322, -40], [306, -4], [330, 30], [312, 74], [344, 112], [330, 150]],
	[[330, 30], [366, 44], [384, 78]],
	[[312, 74], [280, 92], [270, 124]],
];

/** The points as the drawing commands of an SVG path. */
export const line = (points: readonly Pt[], close = false) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('') + (close ? 'Z' : '');

/** The pieces it breaks into: every face falls apart where the crack ends, and each piece flies away from there. */
const HEART: Pt = [310, 210];
export const SHARDS = FACES.flatMap(([corners, color], n) => {
	const from = n ? corners[0] : HEART;
	const ring = n ? corners.slice(1) : [...corners, corners[0]];
	return ring.slice(1).map((next, i) => {
		const piece = [from, ring[i], next];
		const x = piece.reduce((s, p) => s + p[0], 0) / 3 - HEART[0], y = piece.reduce((s, p) => s + p[1], 0) / 3 - HEART[1];
		const far = Math.hypot(x, y) || 1;
		const push = 150 + ((n * 7 + i * 5) % 6) * 28;
		return {
			path: line(piece, true),
			color,
			x: Math.round((x / far) * push),
			y: Math.round((y / far) * push),
			turn: (i % 2 ? 1 : -1) * (24 + ((n * 5 + i * 3) % 5) * 14),
		};
	});
});

export const RIM = [A, B, C, D, E, F, G, H, I, J];

/** The coin he lifts flashes in three places: four pointed stars, like the glints in the games. */
export const GLINTS = [[142, 6, 20], [300, -14, 13], [318, 66, 9]].map(([x, y, r]) => {
	const n = r * 0.14;
	return `M${x} ${y - r}Q${x + n} ${y - n} ${x + r} ${y}Q${x + n} ${y + n} ${x} ${y + r}Q${x - n} ${y + n} ${x - r} ${y}Q${x - n} ${y - n} ${x} ${y - r}Z`;
});
