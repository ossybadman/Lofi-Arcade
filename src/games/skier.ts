/**
 * Lofi on his skis in Avalanche Run. He faces us, and every part of him answers to the slope in its own time: his knees sink
 * and swing into a turn, his outside arm goes out, his head stays level and his skis point where he goes. On speed ice he
 * goes right down over his knees with his poles back under his arms. In a jump his arms go up, and he lands in his knees.
 * When he runs into something he is thrown off his feet, sits in the snow with his skis in the air, and gets up again.
 */
import { clamp, ell, reduceMotion } from './draw';
import { PAINT } from './lofi';
import { between, drawFigure, FIST, seated, stance, type XY } from './lofi-figure';
import { drawShield } from './shield';
import { Spring } from './spring';

/** What happens to him on the slope right now. */
export interface Ride {
	/** how hard he carves, from -1, left, to 1, right */
	turn: number;
	/** which way he goes: 0 is straight down the slope, and above 0 to the right */
	path: number;
	/** how much of a jump is over, from 0 to 1, or null on the snow */
	air: number | null;
	boost: boolean;
	/** how long ago he ran into something, in seconds, or null once he is steady again */
	hit: number | null;
	/** which way that threw him: -1 is left, 1 is right */
	thrown: number;
	/** 1 as he lands, 0 a moment later */
	land: number;
	/** he has his shield in the hand at our right */
	shield: boolean;
	/** the time, for the bumps under him */
	t: number;
}

const SIDES = [0, 1] as const;
/** His left side and his right side, as we see them. */
type Pair = readonly [number, number];
const both = (v: number): Pair => [v, v];

/** How he holds himself. */
interface Pose {
	/** how far his knees bend, how far he bends over them, how far his head comes down, and how much further apart his feet are */
	crouch: number;
	bow: number;
	duck: number;
	wide: number;
	/** 1 when he sits in the snow */
	sit: number;
	lean: number;
	torso: number;
	/** how far he tilts his head, on top of keeping it level */
	nod: number;
	/** how far the tips of his skis are apart */
	apart: number;
	lift: Pair;
	bend: Pair;
	/** how far the tip of each pole swings out. At 0 it hangs down, past 1.6 it points up. */
	pole: Pair;
}
/** Straight down the slope: his knees are loose, and his elbows a little out. */
const EASY = { crouch: 0.32, lift: 0.4, bend: -0.24, pole: 0.28 };
/** On speed ice: right down, his fists in front of him and his poles back under his arms. */
const TUCK = { crouch: 1.03, bow: 1.05, duck: 7, lift: both(0.42), bend: both(-1.5), pole: both(2.15) };
/** As he lands. It is over in a moment, so this pushes him down harder than he can go. */
const LANDING = { crouch: 1.3, bow: 0.65, duck: 4, wide: 2.5, lift: both(1.3), bend: both(-0.3), pole: both(0.9) };
/** After a crash he flies for the first part of it, then sits in the snow, and from here on he gets up. In seconds. */
export const THROWN = 0.2;
export const UP_AGAIN = 0.5;

/** His shield: how tall it is in his own units, and the spot on his arm where he holds it. */
const SHIELD = { tall: 34, on: [-20.5, -60.5] as XY };
/** How tall it is when he is drawn at s. */
export const shieldTall = (s: number) => SHIELD.tall * s;

const PARTS = ['crouch', 'bow', 'duck', 'wide', 'sit', 'lean', 'torso', 'apart'] as const;

export class Skier {
	// his skis answer at once, then his knees and his body, and his arms, his head and his poles follow
	private heading = new Spring(0, 1600, 72);
	private turn = new Spring(0, 420, 34);
	private parts = {
		crouch: new Spring(EASY.crouch, 330, 23),
		bow: new Spring(0, 280, 27),
		duck: new Spring(0, 240, 25),
		wide: new Spring(0, 280, 27),
		sit: new Spring(0, 560, 38),
		lean: new Spring(0, 420, 32),
		torso: new Spring(0, 150, 16),
		apart: new Spring(0, 300, 25),
	};
	private head = new Spring(0, 90, 11);
	private lifts = [new Spring(EASY.lift, 170, 17), new Spring(EASY.lift, 170, 17)];
	private bends = [new Spring(EASY.bend, 130, 15), new Spring(EASY.bend, 130, 15)];
	private poles = [new Spring(EASY.pole, 80, 9), new Spring(EASY.pole, 80, 9)];
	/** how far the tips of his skis are up in a jump, and how far a crash has thrown him off the snow */
	private tips = 0;
	private hop = 0;

	step(dt: number, { turn, path, air, boost, hit, thrown, land, shield, t }: Ride) {
		const wave = (speed: number, off = 0) => (reduceMotion ? 0 : Math.sin(t * speed + off));
		const jump = air != null && hit == null;
		// 1 for the arm on the outside of the turn, and below 0 for the one on the inside
		const out = [turn, -turn];
		const pose: Pose = {
			// lower in hard turns
			crouch: EASY.crouch + Math.abs(turn) * 0.28 + wave(8) * 0.05,
			bow: 0,
			duck: 0,
			wide: 0,
			sit: 0,
			lean: turn * 0.27,
			torso: turn * 0.1,
			nod: 0,
			apart: 0,
			lift: [0, 1].map((i) => EASY.lift + (out[i] > 0 ? 0.62 : 0.25) * out[i]) as unknown as Pair,
			bend: [0, 1].map((i) => EASY.bend + Math.max(0, out[i]) * 0.36) as unknown as Pair,
			pole: [0, 1].map((i) => EASY.pole - out[i] * 0.15) as unknown as Pair,
			...(hit != null ? fall(hit, thrown, wave) : jump ? leap(air, turn) : land > 0.3 ? LANDING : boost ? { ...TUCK, crouch: TUCK.crouch + wave(34) * 0.03 } : {}),
		};
		// down on speed ice he keeps his shield at his side, so he sees where he goes
		if (shield && pose.bend[1] < -1) Object.assign(pose, { lift: [pose.lift[0], 0.62], bend: [pose.bend[0], -0.55] });
		this.turn.to(hit != null ? 0 : jump ? turn * 0.3 : turn, dt);
		this.heading.to(hit != null && hit < UP_AGAIN ? 0 : clamp(-0.7 * path, -0.6, 0.6) * (jump ? 0.4 : 1), dt);
		for (const part of PARTS) this.parts[part].to(pose[part], dt);
		this.head.to(-0.45 * (this.parts.lean.at + this.parts.torso.at) + pose.nod, dt);
		for (const i of SIDES) {
			this.lifts[i].to(pose.lift[i], dt);
			this.bends[i].to(pose.bend[i], dt);
			this.poles[i].to(pose.pole[i], dt);
		}
		this.tips = jump ? 0.3 * Math.sin(air * Math.PI) : 0;
		const hop = (from: number, to: number, up: number) => (hit != null && hit > from && hit < to ? up * Math.sin((Math.PI * (hit - from)) / (to - from)) : 0);
		this.hop = reduceMotion ? 0 : hop(0, THROWN, 22) + hop(UP_AGAIN, UP_AGAIN + 0.18, 9);
	}

	/** With his skis at (x, y), or `up` above it in a jump. Gives back where the middle of his head is, and where he has his shield, or would have it. */
	draw(c: CanvasRenderingContext2D, x: number, y: number, s: number, { way = 1, up = 0, alpha = 1, t = 0, shield = false }) {
		up += this.hop * s;
		const { crouch, bow, duck, wide, sit, lean, torso, apart } = this.parts;
		const down = clamp(sit.at, 0, 1);
		const stand = stance({ turn: this.turn.at, crouch: clamp(crouch.at, 0, 1.12), lean: lean.at, torso: torso.at, bow: Math.max(0, bow.at), wide: wide.at });
		const joints = down ? between(stand, seated({ lean: lean.at }), down) : stand;
		const arm = (i: 0 | 1) => ({ lift: Math.max(0, this.lifts[i].at), bend: this.bends[i].at });
		const skis = joints.legs.map(({ toe }, i) => ({ at: [toe[0], toe[1] - 1] as XY, turn: this.heading.at - (i * 2 - 1) * (apart.at - 0.02) }));
		const drawSkis = (g: CanvasRenderingContext2D) => skis.forEach(({ at, turn }) => drawSki(g, at, turn, this.tips));
		drawShade(c, x, y, s, up, down, skis);
		let guard: XY = [x, y];
		const { head } = drawFigure(c, x, y - up, s, {
			joints,
			arms: [arm(0), arm(1)],
			way,
			head: this.head.at,
			duck: duck.at,
			alpha,
			t,
			under: (g) => {
				if (down < 0.5) drawSkis(g);
				if (down < 0.1 && up < 1) skis.forEach(({ at, turn }) => drawLips(g, at, turn, t));
			},
			held: (g, at) => SIDES.forEach((i) => (i && shield) || drawPole(g, at(i, FIST), (i * 2 - 1) * this.poles[i].at)),
			worn: (g, at) => {
				const [gx, gy] = at(1, SHIELD.on);
				guard = [x + gx * s, y - up + gy * s];
				// it leans with him and with his arm, but stays nearly upright
				const { lift, bend } = arm(1);
				if (shield) drawShield(g, gx, gy, SHIELD.tall, lean.at * 0.5 - clamp((lift + bend) * 0.16, 0, 0.35));
			},
			// sitting, he has them in front of him
			over: (g) => down >= 0.5 && drawSkis(g),
		});
		return { head, guard };
	}
}

/** In a jump: off with long legs, then his knees and his arms come up, and near the end his legs reach for the snow. */
function leap(air: number, turn: number): Partial<Pose> {
	const lean = { lean: turn * 0.1 };
	if (air > 0.74) return { ...lean, crouch: 0, lift: both(0.9), bend: both(0.1), pole: both(0.1) };
	return { ...lean, crouch: air < 0.14 ? 0 : 0.5, wide: air < 0.14 ? 0 : 2.5, lift: both(2.1), bend: both(0.4), pole: both(0) };
}

/** A crash: thrown off his feet, down in the snow, and up again. */
function fall(hit: number, thrown: number, wave: (speed: number, off?: number) => number): Partial<Pose> {
	if (hit < THROWN) {
		const [near, far] = [1.7, 2.4];
		return { crouch: 0.35, wide: 9, lean: thrown * 0.45, torso: thrown * 0.2, nod: thrown * -0.3, apart: 0.9, sit: hit > THROWN - 0.05 ? 1 : 0, lift: thrown > 0 ? [near, far] : [far, near], bend: both(0.3), pole: both(1.2) };
	}
	if (hit < UP_AGAIN) return { crouch: 0.9, sit: 1, lean: wave(6) * 0.05, torso: 0, nod: wave(7, 1) * 0.16, duck: 2, apart: 2.45 + wave(9) * 0.06, lift: both(0.78 + wave(8) * 0.05), bend: both(0.1), pole: both(1.35) };
	return { crouch: 0.7, lean: 0, torso: 0, lift: both(1.1), bend: both(0), pole: both(0.6) };
}

/** A ski seen from above, its tip down. Where his foot stands on it is (0, 0). */
export const SKI = 'M-3.6-17Q0-19.4 3.6-17L4.1 5 4.9 20C5.1 27.5 2.8 32 0 32.4-2.8 32-5.1 27.5-4.9 20L-4.1 5Z';
/** The snow right under it, pressed down and in its shade. */
export const SHADE = 'M-5.2-18.6Q0-21.8 5.2-18.6L5.8 5 6.7 20.4C7 29.6 3.7 35 0 35.6-3.7 35-7 29.6-6.7 20.4L-5.8 5Z';
/** The snow its edges push up, one jagged line on each side, and the same a moment later. */
const LIPS = [
	['M4.3-4L2.9-1.2 4.5 1 2.7 4.4 4.8 6.6 3.2 10.4 5.3 13 3.7 16.6 5.7 20.4', 'M-4.3-1L-3-3.4-4.4 3-2.8 5.8-4.8 9-3.3 12.2-5.2 15-3.9 18.4-5.6 22'],
	['M4.2-2L3 1.2 4.6 3.4 2.9 6.6 5 9.4 3.4 12.6 5.4 15.6 4 18.8 5.6 22', 'M-4.2-4L-2.9-.8-4.5 1.2-2.7 4.6-4.8 7-3.2 10.4-5.2 13-3.8 16.4-5.7 20'],
];
let drawn: { ski: Path2D; light: Path2D; shade: Path2D; lips: { line: Path2D; snow: Path2D }[][] } | undefined;
const made = () =>
	(drawn ??= {
		ski: new Path2D(SKI),
		light: new Path2D('M-6-22H-2L-2.5 20C-2.5 26-1 28 .6 28.4L0 36H-6Z'),
		shade: new Path2D(SHADE),
		lips: LIPS.map((lines) => lines.map((d, i) => ({ line: new Path2D(d), snow: new Path2D(`${d}L${i ? '-8.6 20-8.4-2' : '8.6 20 8.4-3'}Z`) }))),
	});

/** A green ski under one foot, in the colors of the official skiing picture. Its tip points at us, and `up` takes it off the snow. */
function drawSki(c: CanvasRenderingContext2D, [x, y]: XY, turn: number, up: number) {
	const { ski, light } = made();
	c.save();
	c.translate(x, y);
	c.rotate(turn);
	c.scale(1, 1 - up);
	c.fillStyle = PAINT.green;
	c.fill(ski);
	c.save();
	c.clip(ski);
	c.fillStyle = PAINT.lime;
	c.fill(light);
	c.restore();
	c.strokeStyle = PAINT.ink;
	c.lineWidth = 1.7;
	c.stroke(ski);
	// where its tip bends up
	c.lineWidth = 1.1;
	c.beginPath();
	c.moveTo(-4.2, 23.6);
	c.quadraticCurveTo(0, 26.2, 4.2, 23.6);
	c.stroke();
	c.restore();
}

/** The snow a ski cuts through, over its edges, as in the official skiing picture. */
function drawLips(c: CanvasRenderingContext2D, [x, y]: XY, turn: number, t: number) {
	c.save();
	c.translate(x, y);
	c.rotate(turn);
	c.strokeStyle = PAINT.ink;
	c.lineWidth = 0.9;
	for (const { line, snow } of made().lips[reduceMotion ? 0 : Math.floor(t * 12) % 2]) {
		c.fillStyle = '#ffffff';
		c.fill(snow);
		c.stroke(line);
	}
	c.restore();
}

/** What he and his skis leave on the snow under him: the shade of each ski right where it lies, and his own. In a jump it stays on the slope and gets small. */
function drawShade(c: CanvasRenderingContext2D, x: number, y: number, s: number, up: number, down: number, skis: { at: XY; turn: number }[]) {
	const k = Math.max(0.3, 1 - up / 130);
	c.save();
	c.translate(x, y);
	c.scale(s * k, s * k);
	c.fillStyle = 'rgba(20,45,90,.15)';
	ell(c, 0, 7 - down * 6, 25 + down * 8, 17 - down * 4);
	if (down < 0.5) {
		c.fillStyle = 'rgba(38,72,128,.42)';
		for (const { at, turn } of skis) {
			c.save();
			c.translate(at[0] + 0.6, at[1] + 1);
			c.rotate(turn);
			c.fill(made().shade);
			c.restore();
		}
	}
	c.restore();
}

const POLE = 46;
/** A ski pole, held near its top. `turn` is how far its tip swings to the right. Pointing back up the slope it looks shorter. */
function drawPole(c: CanvasRenderingContext2D, [x, y]: XY, turn: number) {
	const long = POLE - 9 * clamp(Math.abs(turn) - 1, 0, 1);
	const at = (far: number) => [x + Math.sin(turn) * far, y + Math.cos(turn) * far] as const;
	for (const [width, color] of [[2.7, PAINT.ink], [1.1, PAINT.pole]] as const) {
		c.lineWidth = width;
		c.strokeStyle = color;
		c.beginPath();
		c.moveTo(...at(-5.5));
		c.lineTo(...at(long));
		c.stroke();
	}
	c.save();
	c.translate(...at(long - 5));
	c.rotate(-turn);
	c.fillStyle = PAINT.pole;
	ell(c, 0, 0, 3, 1.2);
	c.lineWidth = 1.1;
	c.strokeStyle = PAINT.ink;
	c.beginPath();
	c.ellipse(0, 0, 3, 1.2, 0, 0, Math.PI * 2);
	c.stroke();
	c.restore();
}
