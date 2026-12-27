/**
 * Our own Lofi, with joints. He is drawn in code from the lines in lofi-parts.ts: one traced side and its mirror, one arm
 * and its mirror, and his head. When he moves, every point of his outline goes with the bones near it, so his fur bends the
 * way it does over real limbs. He is never cut up, covered or turned like a card.
 *
 * One unit is 1/117 of his height. His feet stand at (0, 0), up is negative, and left and right are ours, not his.
 */
import { run, SELF, shoeAt, type Hand, type Side, type XY } from './body';
import type { Colors } from './cloth';
import { dress, dressArm, handsIn } from './clothes';
import { clamp } from './draw';
import { extraInk, faded, PAINT } from './lofi';
import { PARTS } from './lofi-parts';
import { outfit } from './outfit';
import type { Wearer } from './wearer';

export type { XY };
const SIDES = [0, 1] as const;
/** The same for his left side and his right side. */
const both = <T>(make: (side: Side) => T): [T, T] => [make(0), make(1)];

interface Leg {
	hip: XY;
	knee: XY;
	foot: XY;
	toe: XY;
}
export interface Joints {
	top: XY;
	chest: XY;
	pelvis: XY;
	/** the left one, then the right one */
	legs: readonly [Leg, Leg];
	/** How far his knees come toward us, in front of his belly: 0 not at all, 1 all the way. */
	knees?: number;
}
export interface Arm {
	/** How far it is lifted out to the side: 0 hangs down, 1.5 is level, 3 points up. */
	lift: number;
	/** How much further it bends that way at the elbow. */
	bend?: number;
}
export interface Figure {
	joints: Joints;
	/** the left one, then the right one */
	arms: readonly [Arm, Arm];
	/** Which way he looks: 1 is right, -1 is left. */
	way?: number;
	/** How far his head is tilted, on top of the way his chest leans. */
	head?: number;
	/** How far his head comes down in front of his chest. */
	duck?: number;
	alpha?: number;
	/** The time, for cloth that sways. */
	t?: number;
	/** What goes with him, painted in his own units: under his feet, in his fists, and on his arms. `arm` finds a point of an arm. */
	under?: (c: CanvasRenderingContext2D, arm: (side: Side, p: XY) => XY) => void;
	held?: (c: CanvasRenderingContext2D, arm: (side: Side, p: XY) => XY) => void;
	worn?: (c: CanvasRenderingContext2D, arm: (side: Side, p: XY) => XY) => void;
	/** What is in front of all of him. */
	over?: (c: CanvasRenderingContext2D) => void;
}

// ---------- how he was traced ----------
const mirror = ([x, y]: XY): XY => [-x, y];
const LEFT: Leg = { hip: [-7.6, -49], knee: [-12, -29], foot: [-14.9, -9.5], toe: [-16, -1] };
const RIGHT: Leg = { hip: mirror(LEFT.hip), knee: mirror(LEFT.knee), foot: mirror(LEFT.foot), toe: mirror(LEFT.toe) };
/** Standing still, the way he was traced. */
export const STILL: Joints = { top: [0, -100], chest: [0, -86], pelvis: [0, -53], legs: [LEFT, RIGHT] };

/** The left arm: where it meets his side, where it turns and bends, and the middle of his fist. */
const PIT: XY = [-10, -84.6];
const SHOULDER: XY = [-15, -88];
const ELBOW: XY = [-21, -74];
export const FIST: XY = [-18.6, -56];
/** Where the line of his armpit starts on his side, and the way it goes there: on his side, and on his sleeve. */
const SEAM: XY = [-11.4, -81.9];
const UP_HIS_SIDE: XY = [0.25, -0.97];
const UP_HIS_SLEEVE: XY = [0.36, -0.93];
/** His head turns here. It is a little bigger than in the pictures, so his face shows from far away. */
const NECK: XY = [0, -96];
const HEAD = 1.15;

/** The bones of his trunk, each with how far it pulls. His arms and his legs turn at their joints instead. */
const BONES: { ends: (j: Joints) => readonly [XY, XY]; reach: number }[] = [
	{ ends: (j) => [j.chest, j.top], reach: 12 },
	{ ends: (j) => [j.pelvis, j.chest], reach: 14 },
];

// ---------- sums ----------
/** 0 up to a, 1 from b on, and soft in between. */
const soft = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};
const turned = ([x, y]: XY, [ox, oy]: XY, a: number): XY => {
	const [k, s] = [Math.cos(a), Math.sin(a)];
	return [ox + (x - ox) * k - (y - oy) * s, oy + (x - ox) * s + (y - oy) * k];
};
/** How far a point is from the line between two others. */
const away = (x: number, y: number, [ax, ay]: XY, [bx, by]: XY) => {
	const [dx, dy] = [bx - ax, by - ay];
	const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
	return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};
/** What a canvas calls a transform: a point goes to (ax + cy + e, bx + dy + f). */
type Move = readonly [a: number, b: number, c: number, d: number, e: number, f: number];
const moved = ([a, b, c, d, e, f]: Move, x: number, y: number): XY => [a * x + c * y + e, b * x + d * y + f];
/** The move that takes a bone from where it was traced to where it is now. Shorter it gets thicker, longer it gets thinner. */
function carry([ax, ay]: XY, [bx, by]: XY, [cx, cy]: XY, [dx, dy]: XY): Move {
	const was = Math.hypot(bx - ax, by - ay);
	const is = Math.max(0.1, Math.hypot(dx - cx, dy - cy));
	const [ux, uy, vx, vy] = [(bx - ax) / was, (by - ay) / was, (dx - cx) / is, (dy - cy) / is];
	const long = is / was;
	const wide = clamp(long ** -0.5, 0.88, 1.15);
	const a = long * ux * vx + wide * uy * vy;
	const b = long * ux * vy - wide * uy * vx;
	const c = long * uy * vx - wide * ux * vy;
	const d = long * uy * vy + wide * ux * vx;
	return [a, b, c, d, cx - a * ax - c * ay, cy - b * ax - d * ay];
}

// ---------- his lines, and what each of their points goes with ----------
interface Point {
	x: number;
	y: number;
}
/** How far a point turns with his thigh, with his shin and with his foot. */
interface Turns {
	thigh: number;
	shin: number;
	foot: number;
}
interface BodyPoint extends Point, Turns {
	/** which bones, and how much of each */
	bones: [bone: number, share: number][];
	/** how much of it is his leg instead */
	leg: number;
	/** how much of the arm on its side: his shoulder goes up with it */
	arm: number;
}
interface ArmPoint extends Point {
	shoulder: number;
	elbow: number;
}
type Lines<P> = { color: keyof typeof PAINT; loops: P[][] }[];

/** The points of every line in a drawing, in his own units. */
const points = (d: string): XY[][] =>
	d.split('M').slice(1).map((line) => {
		let [x, y] = [0, 0];
		const steps = (line.match(/-?\d+/g) ?? []).map(Number);
		return Array.from({ length: steps.length / 2 }, (_, i): XY => [(x += steps[i * 2]) / 20, (y += steps[i * 2 + 1]) / 20]);
	});
/** The same closed line with more points where they are far apart, so it can bend there too. */
const fine = (loop: XY[], step: number) =>
	loop.flatMap(([x, y], i) => {
		const [u, v] = loop[(i + 1) % loop.length];
		const n = Math.max(1, Math.ceil(Math.hypot(u - x, v - y) / step));
		return Array.from({ length: n }, (_, k): XY => [x + ((u - x) * k) / n, y + ((v - y) * k) / n]);
	});
/** How much a point goes with the left arm. Below the armpit it is on the arm or it is not, above it that changes little by little. */
function withArm(x: number, y: number, onArm: boolean) {
	if (y >= PIT[1]) return onArm ? 1 : 0;
	const share = 1 - soft(0.2, 1.34, Math.atan2(PIT[1] - y, PIT[0] - x));
	const far = soft(0.8, 4.5, Math.hypot(x - PIT[0], y - PIT[1]));
	return onArm ? 1 - (1 - share) * far : share * far;
}
/** Below his ankle all of a point turns with his foot. */
const withFoot = (y: number) => soft(-11.5, -7, y);
function onBody([x, y]: XY): BodyPoint {
	const pulls = BONES.map(({ ends, reach }) => 1 / (0.02 + (away(x, y, ...ends(STILL)) / reach) ** 2) ** 3);
	const all = pulls.reduce((sum, pull) => sum + pull, 0);
	// his legs part lower down between them than at his hips
	const out = clamp(Math.abs(x) / 14, 0, 1);
	return {
		x,
		y,
		bones: pulls.map((pull, bone) => [bone, pull / all]),
		leg: soft(-62, -52, y),
		thigh: soft(-45.2 - out * 11, -37 - out * 6, y),
		shin: soft(-35, -23, y),
		foot: withFoot(y),
		arm: withArm(-Math.abs(x), y, false),
	};
}
const onArm = ([x, y]: XY): ArmPoint => ({ x, y, shoulder: withArm(x, y, true), elbow: soft(ELBOW[1] - 6, ELBOW[1] + 5, y) });
/** The edges of his body, for what he wears: they go with the same bones as his fur. Both arms are worked out on the left. */
const EDGES = {
	trunk: { dark: SELF.trunk.dark.map(onBody), light: SELF.trunk.light.map(onBody) },
	arm: { out: SELF.arms[0].dark.map(onArm), in: SELF.arms[0].light.map(onArm) },
	legs: SELF.legs.map(({ dark, light }) => ({ dark: dark.map(onBody), light: light.map(onBody) })),
	shoes: SELF.shoes.map((shoe) => shoeAt(shoe, onBody)),
};

/** The round top of his left knee, from the outside to the inside, a little further out by `more`. `k` is how big it has got. */
const KNEE: XY = [-10.9, -29.5];
const dome = (k: number, more: number, tufts = 1) =>
	Array.from({ length: 17 }, (_, i): XY => {
		const a = Math.PI * (1 + i / 16);
		const tuft = more + [-0.35, 0, 0.7][i % 3] * tufts;
		return [KNEE[0] + Math.cos(a) * (6 + 3.3 * k + tuft), KNEE[1] + Math.sin(a) * (6 + 3.6 * k + tuft)];
	});
/** His left leg from the knee down. His knee is nearer to us, so his leg gets wider toward it. */
const lower = (line: readonly XY[], k: number, more: number, tufts = 1) => {
	const down = line.filter(([, y]) => y > KNEE[1]).map(([x, y]): XY => {
		const middle = -14.4 + ((KNEE[0] + 14.4) * (y + 10)) / (KNEE[1] + 10);
		return [middle + (x - middle) * (1 + 0.27 * k * soft(-13, KNEE[1], y)), y];
	});
	return [...dome(k, more, tufts), ...down.reverse()];
};
/** Under his knee his shin goes back, into the shade. */
/** The same leg in the cloth of his pants, down to their end. */
const PANTS_LEG = [...run(SELF.legs[0], 0, 0.5, 0.88), ...run(SELF.legs[0], 1, 0.88, 0.5)];
/** What is above his feet, of one leg. */
const SHIN: XY[] = [[-44, -60], [-44, -11], [6, -11], [6, -60]];
const UNDER: XY[] = [[-26, -4], [-24, -24], [-21.5, -21], [-19.5, -22.2], [-17.5, -18.4], [-15.6, -19.8], [-13.4, -16.6], [-11.2, -18.6], [-9, -17], [-7, -20], [-5, -19.6], [-3, -23], [0, -25], [2, -4]];

let made: { body: Lines<BodyPoint>; arm: Lines<ArmPoint>; knee: Record<'ink' | 'fur' | 'line' | 'cloth', [small: XY[], big: XY[]]> } | undefined;
function lines() {
	if (made) return made;
	const whole = (d: string) => {
		const [half] = points(d);
		return [[...half, ...half.slice(1, -1).reverse().map(mirror)]];
	};
	const feet = points(PARTS.mark.skin);
	const body = [
		['ink', whole(PARTS.side.ink)],
		['fur', whole(PARTS.side.fur)],
		['shade', points(PARTS.mark.shade)],
		['skin', [...feet, ...feet.map((loop) => loop.map(mirror).reverse())]],
	] as const;
	const sizes = (line: (k: number) => XY[]): [XY[], XY[]] => [line(0), line(1)];
	return (made = {
		knee: {
			ink: sizes((k) => lower(points(PARTS.side.ink)[0], k, 0.55 * k)),
			fur: sizes((k) => lower(points(PARTS.side.fur)[0], k, -0.55 * k)),
			cloth: sizes((k) => lower(PANTS_LEG, k, 0.5 * k, 0)),
			line: sizes((k) => [...dome(k, 0.55 * k), ...dome(k, -0.55 * k).reverse()]),
		},
		body: body.map(([color, loops]) => ({ color, loops: loops.map((loop) => fine([...loop], 3).map(onBody)) })),
		arm: (['ink', 'fur', 'shade', 'skin'] as const).map((color) => ({ color, loops: points(PARTS.arm[color]).map((loop) => fine(loop, 1.5).map(onArm)) })),
	});
}

let heads: { color: keyof typeof PAINT; line: Path2D }[] | undefined;
let beard: Path2D | undefined;

// ---------- his legs ----------
const angle = ([ax, ay]: XY, [bx, by]: XY) => Math.atan2(by - ay, bx - ax);
const long = ([ax, ay]: XY, [bx, by]: XY) => Math.hypot(bx - ax, by - ay);
/** The same turn, the short way round. */
const near = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
/** How far a point goes along a bone that looks `by` times as long from here. What is past its end goes all the way. */
function along([x, y]: XY, from: XY, to: XY, by: number): XY {
	const l = long(from, to);
	const [ux, uy] = [(to[0] - from[0]) / l, (to[1] - from[1]) / l];
	const far = clamp((x - from[0]) * ux + (y - from[1]) * uy, 0, l) * (by - 1);
	return [ux * far, uy * far];
}
const plus = ([ax, ay]: XY, [bx, by]: XY): XY => [ax + bx, ay + by];
/**
 * How a leg goes from where it was traced to where it is now. It turns at the hip, at the knee and at the foot and keeps its
 * thickness. `all` is for any point of it, `below` for his knee and what is under it, which turns as one.
 */
function legMove(was: Leg, is: Leg, hips: number) {
	const [thigh, shin, foot] = (['hip', 'knee', 'foot'] as const).map((from, i) => {
		const to = (['knee', 'foot', 'toe'] as const)[i];
		return near(angle(is[from], is[to]) - angle(was[from], was[to]));
	});
	const [upper, under] = [long(is.hip, is.knee) / long(was.hip, was.knee), long(is.knee, is.foot) / long(was.knee, was.foot)];
	const to = ([x, y]: XY, joint: 'hip' | 'knee'): XY => [x + is[joint][0] - was[joint][0], y + is[joint][1] - was[joint][1]];
	const all = (p: XY, at: Turns): XY => {
		// both bones are measured where he was traced, before anything turns
		const [short, shorter] = [along(p, was.hip, was.knee, 1 + (upper - 1) * at.thigh), along(p, was.knee, was.foot, under)];
		if (at.foot) p = turned(p, was.foot, near(foot - shin) * at.foot);
		if (at.shin) p = turned(plus(p, shorter), was.knee, near(shin - thigh) * at.shin);
		if (at.thigh) p = turned(plus(p, short), was.hip, near(thigh - hips) * at.thigh);
		return to(turned(p, was.hip, hips), 'hip');
	};
	const below = (p: XY): XY => to(turned(plus(turned(p, was.foot, near(foot - shin) * withFoot(p[1])), along(p, was.knee, was.foot, under)), was.knee, shin), 'knee');
	return { all, below };
}

// ---------- drawing ----------
/** How far his shoulder goes up with his arm. */
const shrug = (lift: number) => 2 * soft(0.6, 2, lift);
/** Where a point of the left arm goes, seen from his chest: `at` tells how much it turns at the shoulder and at the elbow. */
function lifted(p: XY, { lift, bend = 0 }: Arm, at: { shoulder: number; elbow: number }): XY {
	const [x, y] = turned(at.elbow ? turned(p, ELBOW, bend * at.elbow) : p, SHOULDER, lift * at.shoulder);
	return [x, y - at.shoulder * shrug(lift)];
}

/**
 * Lofi with his feet at (x, y). At s = 1 he is 117 units tall. He has on what the player picked.
 * Gives back where the middle of his head is.
 */
export function drawFigure(c: CanvasRenderingContext2D, x: number, y: number, s: number, figure: Figure): { head: XY } {
	const { joints, arms, way = 1, head = 0, duck = 0, alpha = 1, t = 0, under, held, worn, over } = figure;
	const on = outfit();
	const bones = BONES.map(({ ends }) => carry(...ends(STILL), ...ends(joints)));
	// his chest, his arms and his head go along with each other, and never stretch
	const lean = Math.atan2(joints.chest[0] - joints.pelvis[0], joints.pelvis[1] - joints.chest[1]);
	const [k, n] = [Math.cos(lean), Math.sin(lean)];
	const chest: Move = [k, n, -n, k, joints.chest[0] - k * STILL.chest[0] + n * STILL.chest[1], joints.chest[1] - n * STILL.chest[0] - k * STILL.chest[1]];
	/** A point of his head, as he was traced. */
	const onHead = (px: number, py: number) => {
		const [hx, hy] = turned([px * way * HEAD, NECK[1] + (py - NECK[1]) * HEAD], NECK, head);
		return moved(chest, hx, hy + duck);
	};
	const middle = onHead(0, -106);
	const at = { head: [x + middle[0] * s, y + middle[1] * s] as const };
	if (alpha < 1) {
		faded(c, alpha, x, y, 280 * s, (g) => drawFigure(g, 0, 0, s, { ...figure, alpha: 1 }));
		return at;
	}

	const more = extraInk(s);
	/** Paints his lines, one color after the other. `then` paints what comes right after a color. */
	const trace = <P extends Point>(parts: Lines<P>, place: (p: P) => XY, then?: Partial<Record<keyof typeof PAINT, () => void>>, skin: string = PAINT.skin) => {
		for (const { color, loops } of parts) {
			c.beginPath();
			for (const loop of loops) {
				loop.forEach((p, i) => (i ? c.lineTo(...place(p)) : c.moveTo(...place(p))));
				c.closePath();
			}
			c.fillStyle = color === 'skin' ? skin : PAINT[color];
			c.fill();
			if (color === 'ink' && more) pen(more);
			then?.[color]?.();
		}
	};
	const pen = (width: number) => {
		c.strokeStyle = PAINT.ink;
		c.lineWidth = width;
		c.stroke();
	};
	/** A point seen from his chest, on the left side or in its mirror on the right. */
	const there = (side: Side, p: XY) => moved(chest, side ? -p[0] : p[0], p[1]);
	const arm = (side: Side, p: XY) => there(side, lifted(p, arms[side], { shoulder: 1, elbow: p[1] > ELBOW[1] ? 1 : 0 }));

	const { hip } = joints.legs[0];
	const hips = angle(hip, joints.legs[1].hip);
	const legs = SIDES.map((i) => legMove(STILL.legs[i], joints.legs[i], hips));
	/** Where a point of his body goes. */
	const onHim = (p: BodyPoint): XY => {
		const side = p.x > 0 ? 1 : 0;
		// his shoulder first goes up with his arm, then all of it goes with his bones
		const [px, py] = p.arm ? lifted([side ? -p.x : p.x, p.y], arms[side], { shoulder: p.arm, elbow: 0 }) : [side ? -p.x : p.x, p.y];
		const from: XY = [side ? -px : px, py];
		let [bx, by] = [0, 0];
		for (const [bone, share] of p.bones) {
			const [mx, my] = moved(bones[bone], ...from);
			bx += mx * share;
			by += my * share;
		}
		if (p.leg) {
			const [lx, ly] = legs[side].all(from, p);
			[bx, by] = [bx + (lx - bx) * p.leg, by + (ly - by) * p.leg];
		}
		if (!p.arm) return [bx, by];
		const [cx, cy] = moved(chest, ...from);
		return [bx + (cx - bx) * p.arm, by + (cy - by) * p.arm];
	};
	const onHisArm = (side: Side) => (p: ArmPoint) => there(side, lifted([p.x, p.y], arms[side], p));
	const knees = joints.knees ? drawKnees(c, joints.knees, joints.pelvis, (side, [px, py]) => legs[side].below([side ? -px : px, py])) : undefined;
	const thin = Math.max(0.9, 1 / s);
	const sleeve = (side: Side) => {
		const [out, inner] = [EDGES.arm.out.map(onHisArm(side)), EDGES.arm.in.map(onHisArm(side))];
		return side ? { dark: inner, light: out } : { dark: out, light: inner };
	};
	const shoulders = moved(chest, 0, -92);
	const [a, b] = joints.legs.map((l) => l.toe);
	const him: Wearer | undefined = Object.keys(on).length ? {
		body: {
			trunk: { dark: EDGES.trunk.dark.map(onHim), light: EDGES.trunk.light.map(onHim) },
			arms: both(sleeve),
			pits: SELF.pits,
			legs: both((i) => ({ dark: EDGES.legs[i].dark.map(onHim), light: EDGES.legs[i].light.map(onHim) })),
			shoes: both((i) => shoeAt(EDGES.shoes[i], onHim)),
			hands: both((side): Hand => {
				const [mx, my, rx, ry] = SELF.hands[0];
				return [...arm(side, [mx, my]), rx, ry];
			}),
			fit: {
				head: [...middle, lean + head, 0.62 * HEAD * way],
				brow: [...onHead(1.8, -111.4), lean + head, HEAD * way],
				eyes: [...onHead(2.9, -108.2), lean + head, HEAD * way],
				ear: [...onHead(-6.5, -109.2), lean + head, HEAD * way],
				neck: [...moved(chest, 0.5 * way, -92.5), lean, 0.62 * way],
				back: [...shoulders, lean, 1.12],
				hips: [(hip[0] + joints.legs[1].hip[0]) / 2 + Math.sin(hips) * 4.8, (hip[1] + joints.legs[1].hip[1]) / 2 - Math.cos(hips) * 4.8, hips, 1],
			},
		},
		line: Math.max(1, 1 / s),
		t,
		tall: clamp((Math.hypot(shoulders[0] - (a[0] + b[0]) / 2, shoulders[1] - (a[1] + b[1]) / 2) - 9) / 82, 0.3, 1),
		up: joints.knees,
		knees: knees && ((cloth, short) => knees.again(Math.max(1, 1 / s), cloth, short)),
		// under an arm that hangs down, a sleeve needs no line of its own
		armpit: (side, color) => drawArmpit(c, arms[side], (p) => there(side, p), Math.max(1, 1 / s) * soft(0.2, 0.6, arms[side].lift), color),
	} : undefined;

	c.save();
	c.translate(x, y);
	c.scale(s, s);
	c.lineJoin = 'round';
	c.lineCap = 'round';
	under?.(c, arm);
	if (him) dress(c, 'behind', him);
	trace(lines().body, onHim, knees);
	if (him) for (const step of ['body', 'hips'] as const) dress(c, step, him);
	held?.(c, arm);
	for (const side of SIDES) {
		// the light comes from the right, so only his left arm is in the shade
		trace(side ? lines().arm.filter(({ color }) => color !== 'shade') : lines().arm, onHisArm(side), undefined, handsIn(on) ?? PAINT.skin);
		drawArmpit(c, arms[side], (p) => there(side, p), thin);
		if (him) dressArm(c, side, him);
	}
	worn?.(c, arm);

	c.save();
	c.transform(...chest);
	c.translate(0, duck);
	c.lineJoin = 'round';
	beard ??= new Path2D(PARTS.beard.shade);
	c.save();
	c.scale(way / 20, 1 / 20);
	c.fillStyle = on.body ? 'rgba(12,16,26,.2)' : PAINT.shade;
	c.fill(beard);
	c.restore();
	if (him && (on.body || on.back || on.neck)) {
		c.restore();
		dress(c, 'hood', him);
		c.save();
		c.transform(...chest);
		c.translate(0, duck);
	}
	c.translate(...NECK);
	c.rotate(head);
	c.scale(way * HEAD, HEAD);
	c.translate(-NECK[0], -NECK[1]);
	c.scale(1 / 20, 1 / 20);
	heads ??= (['ink', 'fur', 'skin', 'chin', 'shade', 'ear'] as const).map((color) => ({ color, line: new Path2D(PARTS.head[color]) }));
	for (const { color, line } of heads) {
		c.fillStyle = PAINT[color];
		c.fill(line);
		if (color !== 'ink' || !more) continue;
		c.strokeStyle = PAINT.ink;
		c.lineWidth = (more * 20) / HEAD;
		c.stroke(line);
	}
	c.restore();
	if (him) dress(c, 'front', him);
	over?.(c);
	c.restore();
	return at;
}

/**
 * His knees when they come toward us: round, in front of his belly, which lies in the shade of his chest, with his shins
 * going back under them. `k` is how far they have come. They are painted between the colors of his body.
 */
function drawKnees(c: CanvasRenderingContext2D, k: number, [x, y]: XY, there: (side: Side, p: XY) => XY) {
	const path = (side: Side, line: readonly XY[]) => {
		c.beginPath();
		line.forEach((p, i) => (i ? c.lineTo(...there(side, p)) : c.moveTo(...there(side, p))));
		c.closePath();
	};
	const fill = (color: string, alpha = 1) => {
		c.globalAlpha = alpha;
		c.fillStyle = color;
		c.fill();
		c.globalAlpha = 1;
	};
	const { knee } = lines();
	const grown = (part: keyof typeof knee) => knee[part][0].map(([ax, ay], i): XY => [ax + (knee[part][1][i][0] - ax) * k, ay + (knee[part][1][i][1] - ay) * k]);
	return {
		fur: () => {
			c.save();
			c.clip();
			c.beginPath();
			c.moveTo(x - 26, y + 14);
			for (let u = -1; u < 1.01; u += 1 / 7) c.lineTo(x + u * 21, y - 4 - 5 * u * u - (Math.round(u * 7) % 2 ? 1.8 : 0));
			c.lineTo(x + 26, y + 14);
			fill(PAINT.shade, k);
			c.restore();
			for (const side of SIDES)
				for (const part of ['ink', 'fur'] as const) {
					path(side, grown(part));
					fill(PAINT[part]);
				}
		},
		shade: () => {
			for (const side of SIDES) {
				c.save();
				path(side, grown('fur'));
				c.clip();
				path(side, UNDER);
				fill(PAINT.shade, k);
				c.restore();
				path(side, grown('line'));
				fill(PAINT.ink);
			}
		},
		/** Once more, over what he wears: in the cloth of his pants, or in his own fur. That comes out of the cloth if it is `short`. */
		again: (width: number, cloth?: Colors, short = false) => {
			// his clothes hide his legs, so a knee comes out of them little by little
			const shown = clamp(k * 4, 0, 1);
			const paint = (color: string) => fill(color, shown);
			const line = (color: string, wide: number) => {
				c.globalAlpha = shown;
				c.strokeStyle = color;
				c.lineWidth = wide;
				c.stroke();
				c.globalAlpha = 1;
			};
			const lit = (color: string, dark: string) => {
				paint(color);
				c.save();
				c.clip();
				path(0, UNDER);
				fill(dark, k);
				path(1, UNDER);
				fill(dark, k);
				c.restore();
			};
			for (const side of SIDES) {
				if (cloth) {
					path(side, grown('cloth'));
					line(PAINT.ink, width * 2);
					lit(...cloth);
				}
				if (cloth && !short) continue;
				c.save();
				path(side, SHIN);
				c.clip();
				if (short) {
					// the white hem lies round his knee
					c.translate(0, 5 * k);
					path(side, grown('cloth'));
					line(PAINT.ink, 1.6 + width * 2);
					line('#f4f8ff', 1.6);
					paint('#f4f8ff');
				}
				path(side, grown('ink'));
				paint(PAINT.ink);
				path(side, grown('fur'));
				lit(PAINT.fur, PAINT.shade);
				path(side, grown('line'));
				paint(PAINT.ink);
				c.restore();
			}
		},
	};
}

/** Under a lifted arm: the fur or the cloth between his side and his sleeve, and one line that runs from the one into the other. */
function drawArmpit(c: CanvasRenderingContext2D, arm: Arm, there: (p: XY) => XY, width: number, color: string = PAINT.fur) {
	const { lift } = arm;
	if (lift < 0.04) return;
	const rigid = { shoulder: 1, elbow: 0 };
	const sleeve = lifted(SEAM, arm, rigid);
	const room = Math.min(3.4, 0.25 + 0.42 * Math.hypot(sleeve[0] - SEAM[0], sleeve[1] - SEAM[1]));
	// lifted high, his side goes out toward his arm, and his sleeve comes round further
	const side = turned(UP_HIS_SIDE, [0, 0], -0.95 * soft(1.1, 2.7, lift));
	const back = turned(UP_HIS_SLEEVE, [0, 0], lift);
	const round = room + 5 * soft(1.2, 2.2, lift) + 4.5 * soft(2.2, 3.1, lift);
	const [from, a, b, to] = [SEAM, [SEAM[0] + side[0] * room, SEAM[1] + side[1] * room], [sleeve[0] + back[0] * round, sleeve[1] + back[1] * round], sleeve].map((p) => there(p as unknown as XY));
	const line = () => {
		c.beginPath();
		c.moveTo(...from);
		c.bezierCurveTo(...a, ...b, ...to);
	};
	const patch = (...corners: XY[]) => {
		for (const p of corners) c.lineTo(...there(p));
		c.closePath();
		c.fillStyle = color;
		c.fill();
	};
	line();
	patch(lifted([-15, -84], arm, rigid), [SHOULDER[0], SHOULDER[1] - shrug(lift)], [PIT[0] + 1, PIT[1] - 6], [PIT[0] + 1, PIT[1] + 1]);
	if (lift > 2.1) {
		// over his head, the line of his sleeve ends at his neck
		c.beginPath();
		patch([-10.2, -97.2], [-15, -93.5], [-14, -88], [-4, -88], [-4, -96]);
	}
	if (!width) return;
	line();
	c.strokeStyle = PAINT.ink;
	c.lineWidth = width;
	c.stroke();
}

// ---------- ways to stand and to hang ----------
/**
 * On his feet. They stay where they are while his hips sink and he leans. He faces us, so his knees bend toward us: his thighs
 * look short, his shins stay as long as they are, and a knee only goes aside with the turn. Deeper than in his hardest turns
 * they come out in front of him.
 * `turn` goes from -1, hard to the left, to 1. `crouch` is 1 when he is right down. `bow` is how far he bends forward over
 * his knees, and `wide` how much further apart he has his feet.
 */
export function stance({ turn = 0, crouch = 0, lean = 0, torso = 0, bow = 0, wide = 0 }): Joints {
	const [over, sink] = [turn * 4, crouch * 19];
	const pelvis: XY = [over, STILL.pelvis[1] + sink];
	const chest = pelvis[1] + (STILL.chest[1] - STILL.pelvis[1]) * (1 - bow * 0.45);
	const upper = ([, y]: XY) => turned([over, chest + y - STILL.chest[1]], pelvis, torso);
	const down = soft(0.4, 1, crouch);
	const leg = (m: number): Leg => ({
		hip: [over + m * 7.6, LEFT.hip[1] + sink],
		knee: [m * (10.6 + down * 0.6 + wide * 0.7) + turn * (7 - down * 3), Math.max(LEFT.knee[1] + crouch * 3, LEFT.hip[1] + sink + 2.5)],
		foot: [m * (12 + wide), LEFT.foot[1]],
		toe: [m * (12.6 + wide), LEFT.toe[1]],
	});
	const all = (p: XY) => turned(p, [0, 0], lean);
	const [left, right] = [leg(-1), leg(1)].map((l): Leg => ({ hip: all(l.hip), knee: all(l.knee), foot: all(l.foot), toe: all(l.toe) }));
	return { top: all(upper(STILL.top)), chest: all(upper(STILL.chest)), pelvis: all(pelvis), legs: [left, right], knees: soft(0.7, 0.92, crouch) };
}

/** Down on the snow after a fall: he sits with his knees up and his legs apart. `up` lifts his feet off the snow. */
export function seated({ lean = 0, up = 0 }): Joints {
	const pelvis: XY = [0, -14];
	const upper = ([, y]: XY) => turned([0, pelvis[1] + (y - STILL.pelvis[1]) * 0.94], pelvis, lean);
	const leg = (m: number): Leg => ({ hip: [m * 7.6, -10], knee: [m * 15.5, -17 - up * 4], foot: [m * 21, -5 - up * 9], toe: [m * 22.4, 3 - up * 10] });
	return { top: upper(STILL.top), chest: upper(STILL.chest), pelvis, legs: [leg(-1), leg(1)], knees: 1 };
}

/** On his way from one way to stand to another: `k` is 0 at the first and 1 at the second. */
export function between(a: Joints, b: Joints, k: number): Joints {
	const at = (p: XY, q: XY): XY => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
	const leg = (i: Side): Leg => ({ hip: at(a.legs[i].hip, b.legs[i].hip), knee: at(a.legs[i].knee, b.legs[i].knee), foot: at(a.legs[i].foot, b.legs[i].foot), toe: at(a.legs[i].toe, b.legs[i].toe) });
	const [from, to] = [a.knees ?? 0, b.knees ?? 0];
	return { top: at(a.top, b.top), chest: at(a.chest, b.chest), pelvis: at(a.pelvis, b.pelvis), legs: [leg(0), leg(1)], knees: from + (to - from) * k };
}

/** Where his left fist holds on when he hangs. The right one is in the mirror. */
export const HOLD: XY = [-12, -121];
const UPPER = Math.hypot(ELBOW[0] - SHOULDER[0], ELBOW[1] - SHOULDER[1]);
const LOWER = Math.hypot(FIST[0] - ELBOW[0], FIST[1] - ELBOW[1]);

/** How the left arm has to be lifted and bent to have its fist at a point seen from his chest. Its elbow points out. */
function reach([x, y]: XY): Arm {
	const [dx, dy] = [x - SHOULDER[0], y - SHOULDER[1] + 2];
	const far = Math.min(UPPER + LOWER - 0.05, Math.hypot(dx, dy));
	// all angles are measured from straight down
	const down = (from: XY, to: XY) => Math.atan2(to[0] - from[0], to[1] - from[1]);
	const corner = (a: number, b: number, c: number) => Math.acos(clamp((a * a + b * b - c * c) / (2 * a * b), -1, 1));
	const back = (v: number) => (v > 0.6 ? v - Math.PI * 2 : v);
	const upper = back(Math.atan2(dx, dy) + corner(UPPER, far, LOWER));
	const under = back(Math.atan2(dx, dy) - corner(LOWER, far, UPPER));
	const lift = down(SHOULDER, ELBOW) - upper;
	return { lift, bend: down(ELBOW, FIST) - under - lift };
}

/**
 * Hanging by both hands. `back` is how far his body swings to the left of his hands, `torso`, `legs` and `knee` how much
 * further each part below goes. `tuck` pulls his knees up, and `sink` is how much lower he hangs.
 */
export function hanging({ back = 0, torso = 0, legs = 0, knee = 0, tuck = 0, sink = 0 }): Figure {
	const from = ([x, y]: XY, [dx, dy]: XY, a: number): XY => {
		const [u, v] = turned([dx, dy], [0, 0], a);
		return [x + u, y + v];
	};
	const chest = from([0, HOLD[1]], [0, 34 + sink], back);
	const lean = back + torso;
	const pelvis = from(chest, [0, 33], lean);
	const leg = (m: number): Leg => {
		const hip = from(pelvis, [m * 7.6, 4], lean);
		const kneeAt = from(hip, [m * (1.5 + tuck * 5), 20 - tuck * 9], lean + legs);
		const foot = from(kneeAt, [m * (0.6 - tuck * 3), 19.5 - tuck * 4], lean + legs + knee);
		return { hip, knee: kneeAt, foot, toe: from(foot, [m * 1.1, 8.5], lean + legs + knee * 1.15) };
	};
	const arm = (m: number) => {
		const [x, y] = turned([m * -HOLD[0] - chest[0], HOLD[1] - chest[1]], [0, 0], -lean);
		return reach([m < 0 ? x : -x, y + STILL.chest[1]]);
	};
	return { joints: { top: from(chest, [0, -14], lean), chest, pelvis, legs: [leg(-1), leg(1)] }, arms: [arm(-1), arm(1)] };
}
