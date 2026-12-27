/** What Lofi wears on his trunk and his arms. It is painted along the edges of his body, so it moves and bends the way he does. */
import { at, run, type Side, type Tube } from './body';
import { across, band, BLUE, cloth, corners, CREAM, crossing, DARK, dot, draw, fill, ink, NAVY, oval, through, WHITE, type C, type Colors } from './cloth';
import { COLORS } from './draw';
import { drawDrop } from './sui-coin';
import { finely, levelOf, longOf, waistOf, type Limb, type Paint, type Wearer } from './wearer';

export const TEE: Colors = ['#4da2ff', '#2f7fd9'];
export const GREEN: Colors = ['#2f9e6b', '#1f7a50'];
export const HOODIE_BLUE: Colors = ['#8fa6c4', '#6f87a8'];
export const ICE: Colors = ['#eef6ff', '#c3d6ee'];
const YELLOW: Colors = ['#fdc023', '#f99a1c'];
const FUR: Colors = ['#c4772e', '#9c571d'];

interface Shirt {
	colors: Colors;
	/** how far down his trunk it goes, and how far down his arms */
	end: number;
	sleeve: number;
	/** how much wider it is than he is, on each side */
	loose?: number;
	/** what is on it */
	front?: Paint;
	arm?: Limb;
}
const trunkOf = ({ colors: [color, dark], end, loose = 0, front }: Shirt): Paint => (c, him) => {
	const { body, line, empty, bib } = him;
	const { trunk } = body;
	// in his pants it ends soon, or it would look out beside them
	const hem = bib ? Math.min(end, waistOf(body) + 0.04) : end;
	cloth(c, line, color, () => band(c, trunk, 0, hem, { u: [-loose, 1 + loose], bow: [empty ? 3 : 0, 1.4] }), () => {
		fill(c, dark, () => band(c, trunk, -0.1, 1.2, { u: [-0.5, 0.2] }));
		front?.(c, him);
	});
};
const sleeveOf = ({ colors: [color, dark], sleeve, loose = 0, arm: on }: Shirt): Limb => (c, him, side) => {
	const { body: { arms, pits }, line, empty } = him;
	const arm = arms[side];
	const wide = loose * 1.6;
	c.save();
	// its outline starts where it leaves his trunk. On a shirt alone the upper one does so at the collar, where a round end would show
	const cap = (upper: Side) => ({ cap: empty && side === upper ? 'butt' : 'round' }) as const;
	c.beginPath();
	through(c, run(arm, -wide, pits[side][0], sleeve), true);
	across(c, arm, -wide, 1 + wide, sleeve, 1);
	ink(c, line * 2, cap(0));
	c.beginPath();
	through(c, run(arm, 1 + wide, sleeve, pits[side][1]), true);
	ink(c, line * 2, cap(1));
	c.beginPath();
	band(c, arm, 0, sleeve, { u: [-wide, 1 + wide], bow: [0, 1] });
	c.fillStyle = color;
	c.fill();
	c.clip();
	fill(c, dark, () => band(c, arm, Math.min(...pits[side]) + 0.02, 1.2, { u: [-0.5, 0.26] }));
	on?.(c, him, side);
	c.restore();
	him.armpit?.(side, color);
};
const shirt = (s: Shirt) => ({ trunk: trunkOf(s), arm: sleeveOf(s) });
/** Something flat on his chest, its middle `v` down his trunk. It leans with him, and gets smaller when he bows down. */
function patch(c: C, { body: { trunk } }: Wearer, u: number, v: number, paint: () => void) {
	const [[x, y], [ax, ay], [bx, by]] = [at(trunk, u, v), at(trunk, 0.5, v - 0.22), at(trunk, 0.5, v + 0.22)];
	const size = Math.min(1, Math.hypot(ax - bx, ay - by) / 19.7);
	c.save();
	c.translate(x, y);
	c.rotate(Math.atan2(ax - bx, by - ay));
	c.scale(size, size);
	paint();
	c.restore();
}
/**
 * A print in the middle of his chest, as tall as `tall`. It lies between what hangs over his chest and what goes round his hips.
 * With less room it is smaller, and with next to none it fades away, so it is never cut off. Nothing shows of it under a bib.
 */
function print(c: C, him: Wearer, v: number, tall: number, paint: () => void) {
	const { body, bib, low = 0, high = 1 } = him;
	const end = Math.min(0.85, high);
	const part = tall / longOf(body);
	const size = Math.min(1, (end - low) / part);
	if (bib || size <= 0.5) return;
	const half = (part * size) / 2;
	patch(c, him, 0.5, Math.min(Math.max(v, low + half), end - half), () => {
		c.globalAlpha *= Math.min(1, (size - 0.5) / 0.1);
		legible(c, size);
		paint();
	});
}
/** This big from here on, and one can read it also when all of him is in a mirror. */
function legible(c: C, size: number) {
	const m = c.getTransform();
	c.scale(m.a * m.d < m.b * m.c ? -size : size, size);
}

export const TSHIRT = shirt({
	colors: TEE,
	end: 0.88,
	sleeve: 0.43,
	front: (c, him) => print(c, him, 0.42, 13, () => drawDrop(c, 0, 0, 13)),
});
/** Peaks of white knitting round him. */
const peaks = (c: C, t: Tube, v: number, by: number, n: number) => {
	for (let i = 0; i <= n; i++) {
		const [x, y] = at(t, -0.05 + (i / n) * 1.1, v + (i % 2 ? by : 0));
		if (i) c.lineTo(x, y);
		else c.moveTo(x, y);
	}
};
/** The ribs of a knitted hem. */
export const ribs = (c: C, t: Tube, v0: number, v1: number, n: number) => {
	for (let i = 1; i < n; i++) corners(c, [at(t, i / n, v0), at(t, i / n, v1)]);
};
export const SWEATER = shirt({
	colors: GREEN,
	end: 0.92,
	sleeve: 0.9,
	loose: 0.03,
	front: (c, { body: { trunk } }) => {
		draw(c, WHITE, 1.3, () => (peaks(c, trunk, 0.3, 0.07, 12), peaks(c, trunk, 0.62, -0.07, 12)));
		for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) {
			const [x, y] = at(trunk, u, 0.455);
			fill(c, WHITE, () => (corners(c, [[x, y - 2.2], [x + 1.7, y], [x, y + 2.2], [x - 1.7, y]]), c.closePath()));
		}
		fill(c, GREEN[1], () => band(c, trunk, 0.83, 1.1, { u: [-0.2, 1.2], bow: [1.4, 1.4] }));
		draw(c, GREEN[0], 0.8, () => ribs(c, trunk, 0.86, 1, 12));
	},
	arm: (c, { body: { arms } }, side) => {
		draw(c, WHITE, 1.2, () => (peaks(c, arms[side], 0.46, 0.05, 6), peaks(c, arms[side], 0.6, -0.05, 6)));
		fill(c, GREEN[1], () => band(c, arms[side], 0.81, 1.1, { u: [-0.3, 1.3], bow: [1, 1] }));
		draw(c, GREEN[0], 0.8, () => ribs(c, arms[side], 0.84, 1, 6));
	},
});
export const PARKA = shirt({
	colors: YELLOW,
	end: 0.98,
	sleeve: 0.89,
	loose: 0.06,
	front: (c, { body: { trunk }, line }) => {
		const thin = line * 0.85;
		for (const m of [0, 1]) {
			const u = (from: number, to: number): [number, number] => (m ? [1 - to, 1 - from] : [from, to]);
			// a big pocket with a flap
			draw(c, COLORS.outline, thin, () => band(c, trunk, 0.5, 0.86, { u: u(0.05, 0.4), bow: [0, 0.6] }));
			cloth(c, thin / 2, YELLOW[0], () => band(c, trunk, 0.47, 0.6, { u: u(0.02, 0.42), bow: [0, 0.8] }));
		}
		draw(c, COLORS.outline, thin, () => through(c, run(trunk, 0.59, 0, 1.1), true));
		draw(c, COLORS.outline, line * 1.5, () => through(c, run(trunk, 0.5, 0, 1.1), true));
		draw(c, DARK, 2, () => corners(c, [at(trunk, 0.5, 0.2), at(trunk, 0.5, 0.27)]));
		dot(c, at(trunk, 0.545, 0.9), 1.1, DARK);
	},
	arm: (c, { body: { arms }, line }, side) => draw(c, COLORS.outline, line * 0.85, () => crossing(c, arms[side], -0.2, 1.2, 0.79, 1)),
});
/** The hood of the parka: brown fur all round his head. */
export function drawHood(c: C, him: Wearer) {
	const { body, empty } = him;
	const [x, y, turn] = body.fit.head;
	const size = Math.abs(body.fit.brow[3]);
	/** A round edge of fur. No two tufts are the same, and they all hang down a little. */
	const tufts = (r: number, high: number, n: number) => {
		for (let i = 0; i < n; i++) {
			const a = ((i + 0.3 * Math.sin(i * 3.7)) / n) * Math.PI * 2;
			const tip = a + 0.1 * Math.cos(a) + 0.11;
			const long = r + high * (1 + 0.45 * Math.sin(i * 2.4));
			const [px, py] = [Math.cos(a) * r, Math.sin(a) * r * 1.03];
			if (i) c.lineTo(px, py);
			else c.moveTo(px, py);
			c.quadraticCurveTo(Math.cos(a + 0.03) * (r + high * 0.6), Math.sin(a + 0.03) * (r + high * 0.6) * 1.03, Math.cos(tip) * long, Math.sin(tip) * long * 1.03);
		}
		c.closePath();
	};
	c.save();
	c.translate(x, y);
	c.rotate(turn);
	c.scale(size, size);
	finely(him, () => cloth(c, 1, FUR[1], () => tufts(13.8, 2.6, 23), () => {
		c.translate(1.5, -1.7);
		fill(c, FUR[0], () => tufts(12.6, 2.2, 21));
	}));
	if (empty) cloth(c, 0.9, '#5b3412', () => oval(c, 0.4, 0.6, 9.6, 11));
	c.restore();
}

// ---------- a hoodie ----------
const NAME = { wide: 17.7, tall: 7.7 };
/** His name, with its middle at (0, 0). */
const drawName = (c: C) => draw(c, WHITE, 1.7, () => {
	corners(c, [[-8, -3], [-8, 3], [-5.2, 3]]);
	oval(c, -1.2, 0, 2.3, 3);
	corners(c, [[5.6, -3], [3, -3], [3, 3]]);
	corners(c, [[3, 0.1], [5.1, 0.1]]);
	corners(c, [[8, -3], [8, 3]]);
});
/** The pocket of the hoodie goes from here to there down his trunk. */
const POCKET = [0.62, 0.85] as const;
/** His name on the pocket, as big as there is room for it beside the hand he may have on his hip. It fades as his knees come up in front of it. */
function onPocket(c: C, { body, up = 0 }: Wearer) {
	if (up >= 1) return;
	const [[ax, ay], [bx, by]] = [0.21, body.raised ? 0.66 : 0.79].map((u) => at(body.trunk, u, 0.77));
	c.save();
	c.globalAlpha *= 1 - up;
	c.translate((ax + bx) / 2, (ay + by) / 2);
	c.rotate(Math.atan2(by - ay, bx - ax));
	legible(c, Math.min(Math.hypot(bx - ax, by - ay) / NAME.wide, (0.14 * longOf(body)) / NAME.tall));
	drawName(c);
	c.restore();
}
/** A washed blue hoodie with his name on it and one big pocket. */
export const HOODIE = shirt({
	colors: HOODIE_BLUE,
	end: 0.95,
	sleeve: 0.9,
	loose: 0.05,
	front: (c, him) => {
		const { body, line, low = 0, high = 1, empty } = him;
		// a bag lies over the pocket
		const free = high > 0.85;
		const { trunk } = body;
		const pocket = () => {
			const [top, end] = POCKET;
			c.moveTo(...at(trunk, 0.25, top));
			across(c, trunk, 0.25, 0.75, top, 0.4);
			through(c, [at(trunk, 0.79, 0.69), at(trunk, 0.89, 0.76), at(trunk, 0.91, end)]);
			across(c, trunk, 0.91, 0.09, end, 1.4);
			through(c, [at(trunk, 0.11, 0.76), at(trunk, 0.21, 0.69), at(trunk, 0.25, top)]);
			c.closePath();
		};
		fill(c, HOODIE_BLUE[1], () => band(c, trunk, 0.86, 1.1, { u: [-0.2, 1.2], bow: [1.4, 1.4] }));
		if (free) cloth(c, line * 0.45, HOODIE_BLUE[0], pocket);
		draw(c, HOODIE_BLUE[0], 0.8, () => ribs(c, trunk, 0.88, 1, 12));
		// his name is right under the hood and its strings, or on the pocket when something hangs over his chest, but not over the pocket
		const under = (y: number) => levelOf(body, 'neck', y);
		if (!free || low <= 0.36) print(c, { ...him, low: empty ? 0 : Math.max(low, under(-56)), high: free ? POCKET[0] - 0.02 : high }, empty ? 0.44 : under(-48), NAME.tall, () => drawName(c));
		else if (low < 0.69) onPocket(c, him);
	},
	arm: (c, { body: { arms } }, side) => {
		fill(c, HOODIE_BLUE[1], () => band(c, arms[side], 0.81, 1.1, { u: [-0.3, 1.3], bow: [1, 1] }));
		draw(c, HOODIE_BLUE[0], 0.8, () => ribs(c, arms[side], 0.84, 1, 6));
	},
});
/** The hood of the hoodie, down round his neck, with its two strings. */
export function drawHoodDown(c: C) {
	const strings = () => (corners(c, [[-6, -66], [-6.6, -58.6]]), corners(c, [[6.6, -66], [7, -57.4]]));
	draw(c, COLORS.outline, 3.6, strings);
	draw(c, WHITE, 1.8, strings);
	cloth(c, 1.3, HOODIE_BLUE[0], () => {
		c.moveTo(-14, -90);
		c.bezierCurveTo(-25, -90, -26, -74, -15, -68);
		c.quadraticCurveTo(0, -58, 16, -68);
		c.bezierCurveTo(27, -74, 26, -90, 15, -90);
		c.closePath();
	}, () => fill(c, HOODIE_BLUE[1], () => {
		c.moveTo(-30, -92);
		c.lineTo(-16, -84);
		c.quadraticCurveTo(0, -70, 17, -84);
		c.lineTo(17, -96);
		c.lineTo(-30, -96);
		c.closePath();
	}));
}

// ---------- a warm jacket ----------
/** A fleece jacket with navy edges, a zip and a pocket on his chest. */
export const FLEECE = shirt({
	colors: CREAM,
	end: 0.95,
	sleeve: 0.9,
	loose: 0.06,
	front: (c, him) => {
		const { body: { trunk }, line } = him;
		// little curls
		draw(c, CREAM[1], 0.9, () => {
			for (const [u, v] of [[0.3, 0.3], [0.2, 0.44], [0.4, 0.5], [0.26, 0.62], [0.4, 0.74], [0.16, 0.78], [0.62, 0.62], [0.8, 0.6], [0.7, 0.76], [0.88, 0.78], [0.62, 0.26]]) {
				const [x, y] = at(trunk, u, v);
				c.moveTo(x - 1.3, y);
				c.quadraticCurveTo(x - 0.2, y - 2.4, x + 1.1, y - 0.2);
			}
		});
		patch(c, him, 0.73, 0.44, () => {
			cloth(c, line * 0.45, NAVY[0], () => (corners(c, [[-3.4, -3.6], [3.4, -3.6], [3.4, 2.6], [0, 4], [-3.4, 2.6]]), c.closePath()));
			draw(c, WHITE, 0.8, () => corners(c, [[-2.2, -1.9], [2.2, -1.9]]));
		});
		fill(c, NAVY[0], () => band(c, trunk, 0.87, 1.1, { u: [-0.2, 1.2], bow: [1.4, 1.4] }));
		draw(c, COLORS.outline, 2.6, () => through(c, run(trunk, 0.5, 0, 1.1), true));
		draw(c, WHITE, 0.9, () => through(c, run(trunk, 0.5, 0, 1.1), true));
	},
	arm: (c, { body: { arms } }, side) => {
		draw(c, CREAM[1], 0.9, () => {
			for (const [u, v] of [[0.5, 0.3], [0.7, 0.42], [0.45, 0.56], [0.75, 0.68]]) {
				const [x, y] = at(arms[side], u, v);
				c.moveTo(x - 1.2, y);
				c.quadraticCurveTo(x, y - 2.2, x + 1.1, y);
			}
		});
		fill(c, NAVY[0], () => band(c, arms[side], 0.8, 1.1, { u: [-0.3, 1.3], bow: [1, 1] }));
	},
});
/** The collar of the fleece jacket, up round his neck. */
export const drawFleeceCollar = (c: C) =>
	cloth(c, 1.3, NAVY[0], () => {
		c.moveTo(-18, -88);
		c.quadraticCurveTo(-20, -78, -16, -72);
		c.quadraticCurveTo(0, -61, 17, -72);
		c.quadraticCurveTo(21, -78, 19, -88);
		c.closePath();
	}, () => {
		draw(c, COLORS.outline, 4, () => corners(c, [[0.6, -80], [0.6, -60]]));
		draw(c, WHITE, 1.4, () => corners(c, [[0.6, -80], [0.6, -60]]));
	});

// ---------- what he plays in ----------
/** A soccer jersey, white as ice, with blue stripes, collar and cuffs. */
export const JERSEY = shirt({
	colors: ICE,
	end: 0.9,
	sleeve: 0.44,
	front: (c, { body: { trunk } }) => {
		for (const u of [0.13, 0.41, 0.69]) {
			fill(c, BLUE[0], () => band(c, trunk, -0.1, 1.1, { u: [u, u + 0.18] }));
			if (u < 0.2) fill(c, BLUE[1], () => band(c, trunk, -0.1, 1.1, { u: [u, 0.2] }));
		}
	},
	arm: (c, { body: { arms } }, side) => fill(c, BLUE[0], () => band(c, arms[side], 0.35, 0.6, { u: [-0.3, 1.3], bow: [1, 1] })),
});
/** Its collar. */
export const drawJerseyCollar = (c: C) =>
	cloth(c, 1.3, BLUE[0], () => {
		c.moveTo(-14, -82);
		c.quadraticCurveTo(0, -70, 15, -82);
		c.lineTo(15.4, -77);
		c.quadraticCurveTo(0, -62.5, -14.4, -77);
		c.closePath();
	});

/** The big 3 on the basketball jersey, with its middle at (0, 0). */
export const drawNumber = (c: C) =>
	draw(c, WHITE, 2.5, () => {
		c.moveTo(-3, -5);
		c.lineTo(3, -5);
		c.lineTo(-0.4, -0.9);
		c.bezierCurveTo(4.4, -1.3, 4.6, 5, 0, 5);
		c.quadraticCurveTo(-2, 5, -3.2, 3.4);
	});
/** How far down an arm the armhole of the basketball jersey goes round his shoulder. */
const HOLE = 0.15;
/** A blue basketball jersey with white edges and a big 3. It has no sleeves. */
export const HOOPS = {
	trunk: trunkOf({
		colors: BLUE,
		end: 0.92,
		sleeve: 0,
		front: (c, him) => {
			const { body: { trunk } } = him;
			fill(c, WHITE, () => band(c, trunk, 0.87, 1.1, { u: [-0.2, 1.2], bow: [1.4, 1.4] }));
			print(c, him, 0.52, 12.5, () => drawNumber(c));
		},
	}),
	arm: ((c, { body: { arms }, line }, side) => {
		const arm = arms[side];
		c.save();
		c.beginPath();
		band(c, arm, -0.02, HOLE + 0.1);
		c.clip();
		fill(c, BLUE[side ? 0 : 1], () => band(c, arm, -0.02, HOLE, { bow: [0, -1] }));
		const hole = () => crossing(c, arm, -0.1, 1.1, HOLE, -1);
		draw(c, COLORS.outline, 1.7 + line * 2, hole);
		draw(c, WHITE, 1.7, hole);
		c.restore();
		// the outline on his shoulder goes on over it
		draw(c, COLORS.outline, line, () => through(c, run(arm, side ? 1 : 0, 0, HOLE + 0.06), true));
	}) satisfies Limb,
};
