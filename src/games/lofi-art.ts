/**
 * Slope art in the style of the Lofi the Yeti illustrations: thick dark outlines, flat fills,
 * one darker shade per shape, and drooping snow caps.
 */
import { COLORS, clamp, ell, img, label, reduceMotion, type LofiPose } from './draw';

const INK = COLORS.outline;

function outline(c: CanvasRenderingContext2D, w = 1.6) {
	c.lineWidth = w;
	c.strokeStyle = INK;
	c.lineJoin = 'round';
	c.stroke();
}

/** One tier of a pine: a triangle with a scalloped bottom edge. */
function tierPath(c: CanvasRenderingContext2D, y0: number, w: number, h: number) {
	c.beginPath();
	c.moveTo(-w, y0);
	const n = 4;
	for (let i = 0; i < n; i++) {
		const xa = -w + ((i + 0.5) * 2 * w) / n;
		const xb = -w + ((i + 1) * 2 * w) / n;
		c.quadraticCurveTo(xa, y0 + 4, xb, y0);
	}
	c.lineTo(0, y0 - h);
	c.closePath();
}

/** A drooping snow cap over the top part of a tier. */
function capPath(c: CanvasRenderingContext2D, y0: number, w: number, h: number) {
	const yc = y0 - h * 0.45;
	const wc = w * 0.55;
	c.beginPath();
	c.moveTo(-wc, yc);
	c.quadraticCurveTo(-wc * 0.55, yc + 5, -wc * 0.25, yc + 1);
	c.quadraticCurveTo(0, yc + 6, wc * 0.3, yc + 1);
	c.quadraticCurveTo(wc * 0.65, yc + 4, wc, yc);
	c.lineTo(0, y0 - h);
	c.closePath();
}

/** Pine tree with the base at (x, y). Same footprint as the old tree: about 40 wide and 50 tall at s = 1. */
export function drawLofiTree(c: CanvasRenderingContext2D, x: number, y: number, s: number, hit = false) {
	c.save();
	c.translate(x, y);
	c.scale(s, s);
	c.fillStyle = 'rgba(60,110,160,.2)';
	ell(c, 7, 1, 19, 5);
	// trunk
	c.beginPath();
	c.rect(-3.5, -9, 7, 10);
	c.fillStyle = '#7a5236';
	c.fill();
	outline(c, 1.4);
	const green = hit ? '#77a35f' : '#4f7d3c';
	const shade = hit ? '#5e8a4b' : '#3b6630';
	for (let i = 0; i < 3; i++) {
		const y0 = -7 - i * 13;
		const w = 19 - i * 4.5;
		const h = 23;
		tierPath(c, y0, w, h);
		c.fillStyle = green;
		c.fill();
		// darker right side, like the shaded half of the pines in the art
		c.save();
		tierPath(c, y0, w, h);
		c.clip();
		c.fillStyle = shade;
		c.beginPath();
		c.moveTo(1, y0 - h);
		c.lineTo(w + 2, y0 + 6);
		c.lineTo(3, y0 + 6);
		c.closePath();
		c.fill();
		c.restore();
		tierPath(c, y0, w, h);
		outline(c);
		// snow cap
		capPath(c, y0, w, h);
		c.fillStyle = '#ffffff';
		c.fill();
		c.save();
		capPath(c, y0, w, h);
		c.clip();
		c.fillStyle = '#d4ecf7';
		c.fillRect(0, y0 - h, w, h);
		c.restore();
		capPath(c, y0, w, h);
		outline(c, 1.3);
	}
	c.restore();
}

/** Ice block with the base at (x, y), replacing the grey rock. Same footprint as the rock. */
export function drawIceBlock(c: CanvasRenderingContext2D, x: number, y: number, s: number, seed = 0) {
	c.save();
	c.translate(x, y);
	c.scale(s * (seed % 2 > 1 ? -1 : 1), s);
	c.fillStyle = 'rgba(60,110,160,.2)';
	ell(c, 3, 2, 18, 5);
	const body: [number, number][] = [
		[-15, 1],
		[-17, -8],
		[-9, -17],
		[4, -18],
		[15, -11],
		[16, -2],
		[10, 3],
		[-7, 4],
	];
	const poly = (pts: [number, number][]) => {
		c.beginPath();
		pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
		c.closePath();
	};
	poly(body);
	c.fillStyle = '#b5e1ee';
	c.fill();
	// bright top face
	poly([
		[-17, -8],
		[-9, -17],
		[4, -18],
		[15, -11],
		[3, -7],
		[-8, -6],
	]);
	c.fillStyle = '#e4f8fd';
	c.fill();
	// shaded right face
	poly([
		[15, -11],
		[16, -2],
		[10, 3],
		[5, -3],
		[3, -7],
	]);
	c.fillStyle = '#86c3d8';
	c.fill();
	// facet edges and a crack
	c.strokeStyle = '#6fb0c8';
	c.lineWidth = 1;
	c.beginPath();
	c.moveTo(-8, -6);
	c.lineTo(3, -7);
	c.lineTo(5, -3);
	c.moveTo(-4, -2);
	c.lineTo(-1, -5);
	c.lineTo(2, -1);
	c.stroke();
	// glint
	c.strokeStyle = 'rgba(255,255,255,.95)';
	c.lineWidth = 1.6;
	c.lineCap = 'round';
	c.beginPath();
	c.moveTo(-9, -13);
	c.lineTo(-4, -15);
	c.stroke();
	poly(body);
	outline(c);
	// snow drifted against the base
	c.fillStyle = '#ffffff';
	ell(c, -9, 3, 8, 3);
	ell(c, 6, 4, 6, 2.5);
	c.restore();
}

/**
 * Green skis pointing down the slope toward the viewer, one under each foot. Drawn before Lofi.
 * `feet` are the left and right foot centres (from lofiFoot), so each binding sits right under its
 * boot. `heading` turns the tips the way Lofi is travelling (positive points them left); `air` lifts
 * the tips while jumping; `splay` scissors the tips apart (or crossed when negative), as in a stumble.
 */
export function drawSkis(c: CanvasRenderingContext2D, feet: { x: number; y: number }[], heading: number, air = false, splay = 0) {
	feet.forEach((f, i) => {
		const side = i === 0 ? -1 : 1;
		c.save();
		// each ski turns around its own boot, so it never slides out from under the foot
		c.translate(f.x, f.y);
		// a slight snowplough when riding, tips crossing a little in the air
		c.rotate(heading + side * ((air ? 0.05 : -0.04) + splay));
		// binding centre (6 units below the ski's origin) under the boot
		c.translate(0, 6);
		// ski: tail sticking out behind the foot, long body toward the viewer, curled tip
		const len = air ? 15 : 19;
		c.beginPath();
		c.moveTo(-3.2, -14);
		c.lineTo(3.2, -14);
		c.lineTo(3.6, len - 4);
		c.quadraticCurveTo(3.8, len + 2, 0, len + 3);
		c.quadraticCurveTo(-3.8, len + 2, -3.6, len - 4);
		c.closePath();
		c.fillStyle = '#22a83a';
		c.fill();
		c.save();
		c.clip();
		c.fillStyle = '#14802a';
		c.fillRect(0.8, -16, 4, len + 20);
		c.fillStyle = 'rgba(255,255,255,.45)';
		c.fillRect(-2.2, -13, 1.1, len + 4);
		// binding under the boot
		c.fillStyle = '#2b3a52';
		c.fillRect(-3.4, -8, 6.8, 4);
		c.restore();
		c.lineWidth = 1.4;
		c.strokeStyle = INK;
		c.stroke();
		c.restore();
	});
}

/**
 * Ski poles held in Lofi's mittens, for Lofi drawn at (x, y) with scale `ls` and `pose`. Each pole
 * keeps its length and points from the hand toward the snow. Drawn after Lofi so the poles sit in
 * front of the hands.
 */
export function drawPoles(c: CanvasRenderingContext2D, x: number, y: number, s: number, ls: number, pose: LofiPose, plant = 0) {
	c.save();
	c.translate(x, y);
	c.rotate(pose.lean ?? 0);
	for (const side of [-1, 1]) {
		const { x: hx, y: hy } = lofiHand(ls, pose, side);
		const gx = side * (24 + plant * 4) * s;
		const gy = 6 * s;
		const d = Math.hypot(gx - hx, gy - hy) || 1;
		const len = 40 * s;
		const tx = hx + ((gx - hx) / d) * len;
		const ty = hy + ((gy - hy) / d) * len;
		c.lineCap = 'round';
		c.strokeStyle = INK;
		c.lineWidth = 3.2 * s;
		c.beginPath();
		c.moveTo(hx, hy);
		c.lineTo(tx, ty);
		c.stroke();
		c.strokeStyle = '#a9b6c6';
		c.lineWidth = 1.6 * s;
		c.stroke();
		// basket
		c.beginPath();
		c.ellipse(tx - side * 0.8 * s, ty - 3 * s, 3.2 * s, 1.4 * s, 0, 0, Math.PI * 2);
		c.lineWidth = 1.2 * s;
		c.strokeStyle = INK;
		c.stroke();
	}
	c.restore();
}

/** A soft snow drift for the slope background, like the shaded mounds in the art. */
export function drawDrift(c: CanvasRenderingContext2D, x: number, y: number, w: number) {
	// blue shadow side of the mound
	c.fillStyle = '#bcd5ef';
	c.beginPath();
	c.moveTo(x - w, y);
	c.quadraticCurveTo(x - w * 0.4, y - w * 0.36, x + w * 0.1, y - w * 0.2);
	c.quadraticCurveTo(x + w * 0.6, y - w * 0.13, x + w, y);
	c.closePath();
	c.fill();
	// thin ink line along the top, like the drawn snow edges in the art
	c.strokeStyle = 'rgba(17,26,43,.35)';
	c.lineWidth = 1;
	c.beginPath();
	c.moveTo(x - w, y);
	c.quadraticCurveTo(x - w * 0.4, y - w * 0.36, x + w * 0.1, y - w * 0.2);
	c.quadraticCurveTo(x + w * 0.6, y - w * 0.13, x + w, y);
	c.stroke();
	c.fillStyle = 'rgba(255,255,255,.85)';
	c.beginPath();
	c.moveTo(x - w * 0.7, y - w * 0.12);
	c.quadraticCurveTo(x - w * 0.35, y - w * 0.3, x + w * 0.05, y - w * 0.2);
	c.quadraticCurveTo(x - w * 0.3, y - w * 0.17, x - w * 0.7, y - w * 0.12);
	c.fill();
}

// ---------- Lofi in the art style ----------

const FUR = '#ffffff';
const SHADE = '#d9dfe8';
const SKIN = '#5f95d3';
const SKIN_DARK = '#4677b8';

type Pt = [number, number];

/** Small seeded noise so the fringe looks hand drawn but never flickers between frames. */
function noise(i: number, seed: number) {
	const v = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
	return v - Math.floor(v);
}

/** Walk a closed outline and zigzag it outward: the shaggy fur edge from the art. */
function shaggyPath(c: CanvasRenderingContext2D, pts: Pt[], amp: number, step: number, seed: number) {
	c.beginPath();
	let k = 0;
	for (let i = 0; i < pts.length; i++) {
		const [ax, ay] = pts[i];
		const [bx, by] = pts[(i + 1) % pts.length];
		const len = Math.hypot(bx - ax, by - ay);
		const n = Math.max(1, Math.round(len / step));
		// outward normal for a clockwise outline in screen space
		const nx = (by - ay) / len, ny = -(bx - ax) / len;
		for (let j = 0; j < n; j++) {
			const f = j / n;
			const tip = k % 2 === 0;
			const out = tip ? amp * (0.5 + 0.7 * noise(k, seed)) : -amp * 0.1;
			const px = ax + (bx - ax) * f + nx * out;
			const py = ay + (by - ay) * f + ny * out;
			if (k === 0) c.moveTo(px, py);
			else c.lineTo(px, py);
			k++;
		}
	}
	c.closePath();
}

/** A fur shape: white fill, grey shade on the right, ink fringe outline. */
function fur(c: CanvasRenderingContext2D, pts: Pt[], amp: number, step: number, seed: number, shadeX: number) {
	shaggyPath(c, pts, amp, step, seed);
	c.fillStyle = FUR;
	c.fill();
	c.save();
	c.clip();
	const xs = pts.map((p) => p[0]);
	const ys = pts.map((p) => p[1]);
	const x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
	const g = c.createLinearGradient(shadeX - 6, 0, x1 + 4, 0);
	g.addColorStop(0, 'rgba(217,223,232,0)');
	g.addColorStop(0.35, SHADE);
	g.addColorStop(1, '#c7d0dd');
	c.fillStyle = g;
	c.beginPath();
	c.moveTo(shadeX, y0 - 10);
	c.quadraticCurveTo(shadeX - 4, (y0 + y1) / 2, shadeX + 2, y1 + 10);
	c.lineTo(x1 + 20, y1 + 10);
	c.lineTo(x1 + 20, y0 - 10);
	c.closePath();
	c.fill();
	c.restore();
	shaggyPath(c, pts, amp, step, seed);
	c.lineWidth = 1.6;
	c.strokeStyle = INK;
	c.lineJoin = 'round';
	c.stroke();
}

function mitten(c: CanvasRenderingContext2D, x: number, y: number, r: number, side: number) {
	c.fillStyle = SKIN;
	c.strokeStyle = INK;
	c.lineWidth = 1.6;
	ell(c, x, y, r, r * 1.15);
	c.stroke();
	c.beginPath();
	c.ellipse(x - side * r * 0.85, y - r * 0.35, r * 0.42, r * 0.32, side * 0.7, 0, Math.PI * 2);
	c.fill();
	c.stroke();
	c.lineWidth = 1;
	c.beginPath();
	for (const dx of [-0.3, 0.15]) {
		c.moveTo(x + dx * r, y + r * 0.2);
		c.lineTo(x + dx * r, y + r * 0.85);
	}
	c.stroke();
}

function bigFoot(c: CanvasRenderingContext2D, x: number, y: number, w: number, side: number) {
	c.fillStyle = SKIN;
	c.strokeStyle = INK;
	c.lineWidth = 1.6;
	ell(c, x, y, w, w * 0.5);
	c.stroke();
	c.fillStyle = SKIN_DARK;
	ell(c, x - side * w * 0.2, y + w * 0.1, w * 0.5, w * 0.18);
	for (let i = 0; i < 4; i++) {
		const tx = x + side * (w * 0.15 + i * w * 0.24);
		c.fillStyle = SKIN;
		c.beginPath();
		c.arc(tx, y + w * 0.38, w * 0.17, 0, Math.PI * 2);
		c.fill();
		c.lineWidth = 1;
		c.stroke();
	}
}

interface Build {
	/** head art size and centre height */
	head: number;
	headY: number;
	/** shoulder and hip half widths, shoulder/hip/crotch/ankle heights */
	sw: number;
	hw: number;
	shoulderY: number;
	hipY: number;
	crotchY: number;
	ankleY: number;
	leg: number;
	arm: number;
	armLen: number;
	hand: number;
	footW: number;
	fringe: number;
}

/** Tall and lanky, like the standing, walking and torch art. */
const TALL: Build = { head: 42, headY: -96, sw: 15, hw: 14, shoulderY: -76, hipY: -46, crotchY: -38, ankleY: -7, leg: 10, arm: 8.5, armLen: 34, hand: 6, footW: 11, fringe: 1.8 };

/** Shared pose maths for drawLofiArt and lofiHand, so props always line up with the drawing. */
function rig(pose: LofiPose) {
	const t = pose.t ?? 0;
	const ski = !!pose.ski;
	// walking: legs stride and arms swing; skiing: feet stay planted and the knees flex gently instead
	const walking = !ski && !!pose.bob && !reduceMotion;
	const flex = ski && pose.bob && !reduceMotion ? Math.sin(t * 6) * 0.06 : 0;
	const crouch = clamp((pose.crouch ?? 0) + flex, 0, 1);
	return {
		walking,
		crouch,
		/** how far the hips, chest and head sink when the knees bend */
		drop: crouch * 16,
		stride: walking ? Math.sin(t * 9) * 4 : 0,
		hop: walking ? -Math.abs(Math.sin(t * 9)) * 2 : 0,
		armAngle(side: number) {
			const swing = walking ? Math.sin(t * 9 + (side > 0 ? Math.PI : 0)) * 0.25 : 0;
			const balance = Math.max(0, side * (pose.reach ?? 0)) * 0.95;
			return -side * (0.18 + (pose.arms ?? 0) * 2.45 + balance) + swing;
		},
	};
}

/**
 * Centre of Lofi's foot on `side` (-1 left, 1 right) for drawLofiArt with the same scale and pose,
 * relative to Lofi's origin, including the lean. Lets skis sit right under the boots.
 */
export function lofiFoot(s: number, pose: LofiPose, side: number) {
	const b = TALL;
	const squash = pose.squash ?? 0;
	const r = rig(pose);
	const fx = side * (b.hw - b.leg * 0.2 - r.stride + 2) * s * (1 + squash * 0.12);
	const fy = (b.ankleY + 3 + r.hop) * s * (1 - squash * 0.15);
	const a = pose.lean ?? 0;
	return { x: fx * Math.cos(a) - fy * Math.sin(a), y: fx * Math.sin(a) + fy * Math.cos(a) };
}

/**
 * Where the centre of Lofi's mitten on `side` (-1 left, 1 right) lands for drawLofiArt with the same
 * scale and pose, relative to the feet and before the lean. Lets props sit in Lofi's hands.
 */
export function lofiHand(s: number, pose: LofiPose, side: number) {
	const b = TALL;
	const squash = pose.squash ?? 0;
	const r = rig(pose);
	const a = r.armAngle(side);
	const len = b.armLen + b.hand * 0.6;
	const hx = side * (b.sw + 1) - Math.sin(a) * len;
	const hy = b.shoulderY + 3 + r.drop + Math.cos(a) * len + r.hop;
	return { x: hx * s * (1 + squash * 0.12), y: hy * s * (1 - squash * 0.15) };
}

/**
 * Lofi the Yeti in the art style, feet at (x, y): a tall white body with a shaggy fringe, long arms,
 * blue mittens and big blue feet. The head is the official Lofi head art.
 */
export function drawLofiArt(c: CanvasRenderingContext2D, x: number, y: number, s: number, pose: LofiPose = {}) {
	const b = TALL;
	const squash = pose.squash ?? 0;
	const r = rig(pose);
	c.save();
	c.globalAlpha = pose.alpha ?? 1;
	c.translate(x, y);
	if (pose.shadow !== false) {
		c.fillStyle = 'rgba(20,45,90,.22)';
		ell(c, 0, 0, 28 * s, 6.5 * s);
	}
	if (pose.lean) c.rotate(pose.lean);
	c.scale(s * (1 + squash * 0.12), s * (1 - squash * 0.15));
	if (r.hop) c.translate(0, r.hop);

	const { sw, hw, ankleY: ay, leg } = b;
	// bent knees lower everything above the ankles, so the feet stay put
	const sy = b.shoulderY + r.drop;
	const hy = b.hipY + r.drop;
	const cy = b.crotchY + r.drop;
	const lx = -hw + leg * 0.2 + r.stride, rx = hw - leg * 0.2 - r.stride;
	// knees push outward as they bend; in a turn both knees swing the same way, into the turn
	const turn = clamp(pose.turn ?? 0, -1, 1);
	const splay = r.crouch * 4 * (1 - Math.abs(turn));
	const kneeR = splay + turn * 7;
	const kneeL = -splay + turn * 7;
	// toes point outward when riding straight, and both the way of the turn when turning
	const toes = (side: number) => (Math.abs(turn) > 0.15 ? Math.sign(turn) : side);
	const ky = (hy + ay) / 2;
	const kiy = (cy + ay) / 2;
	const drawArm = (side: number) => {
		c.save();
		c.translate(side * (sw + 1), sy + 3);
		c.rotate(r.armAngle(side));
		const w = b.arm / 2;
		fur(c, [[-w, -2], [w, -2], [w * 0.9, b.armLen], [-w * 0.9, b.armLen]], b.fringe, 3, side + 9, w * 0.2);
		mitten(c, 0, b.armLen + b.hand * 0.6, b.hand, side);
		c.restore();
	};
	// feet under the legs
	bigFoot(c, lx - 2, ay + 3, b.footW, toes(-1));
	bigFoot(c, rx + 2, ay + 3, b.footW, toes(1));
	// torso and legs as one silhouette, clockwise
	const body: Pt[] = [
		[-sw + 2, sy - 3], [sw - 2, sy - 3], [sw + 1, (sy + hy) / 2], [hw, hy],
		[rx + leg / 2 + kneeR, ky], [rx + leg / 2, ay], [rx - leg / 2, ay], [rx - leg / 2 + kneeR, kiy], [2, cy],
		[-2, cy], [lx + leg / 2 + kneeL, kiy], [lx + leg / 2, ay], [lx - leg / 2, ay], [lx - leg / 2 + kneeL, ky],
		[-hw, hy], [-sw - 1, (sy + hy) / 2],
	];
	fur(c, body, b.fringe, 3, 3, sw * 0.35);
	drawArm(-1);
	drawArm(1);
	// fur ruff under the head
	fur(c, [[-b.head * 0.32, sy - 6], [b.head * 0.32, sy - 6], [b.head * 0.26, sy + 2], [-b.head * 0.26, sy + 2]], b.fringe * 1.2, 3.5, 7, b.head * 0.1);
	const head = img('art/lofi-head.png');
	if (head) {
		c.save();
		c.translate(0, b.headY + r.drop);
		if (pose.flip) c.scale(-1, 1);
		c.drawImage(head, -b.head / 2 - 1, -b.head / 2 - 2, b.head, b.head);
		c.restore();
	}
	c.restore();
}

// ---------- white trees ----------

/** A pine buried in snow: white tiers with pale blue shading, like the frosted trees in the art. */
export function drawWhiteTree(c: CanvasRenderingContext2D, x: number, y: number, s: number, hit = false) {
	c.save();
	c.translate(x, y);
	c.scale(s, s);
	c.fillStyle = 'rgba(60,110,160,.2)';
	ell(c, 7, 1, 19, 5);
	c.beginPath();
	c.rect(-3.5, -9, 7, 10);
	c.fillStyle = '#6b4a35';
	c.fill();
	outline(c, 1.4);
	const body = hit ? '#eef6fc' : '#ffffff';
	const shade = hit ? '#c9def0' : '#bcd6ee';
	for (let i = 0; i < 3; i++) {
		const y0 = -7 - i * 13;
		const w = 19 - i * 4.5;
		const h = 23;
		tierPath(c, y0, w, h);
		c.fillStyle = body;
		c.fill();
		c.save();
		tierPath(c, y0, w, h);
		c.clip();
		// blue shadow on the right and along the scalloped edge
		c.fillStyle = shade;
		c.beginPath();
		c.moveTo(1, y0 - h);
		c.lineTo(w + 2, y0 + 6);
		c.lineTo(3, y0 + 6);
		c.closePath();
		c.fill();
		c.fillRect(-w, y0 - 3, w * 2, 8);
		// a few dark needles peeking through the snow
		c.fillStyle = '#5c7f9c';
		for (const [nx, ny] of [
			[-w * 0.45, y0 - 2],
			[w * 0.2, y0 - 7],
		])
			ell(c, nx, ny, 2.2, 1.3);
		c.restore();
		tierPath(c, y0, w, h);
		outline(c);
	}
	c.restore();
}

// ---------- rolling snowball ----------

/**
 * Rolling snowball, resting on (x, y) with radius r. `rot` spins the clumps; `dir` is the roll
 * direction (1 right, -1 left) for the motion puffs behind it.
 */
export function drawSnowball(c: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, dir: number) {
	const cy = y - r;
	c.fillStyle = 'rgba(60,110,160,.22)';
	ell(c, x, y + 2, r * 1.05, 5);
	// powder kicked up behind it
	c.fillStyle = 'rgba(255,255,255,.9)';
	c.strokeStyle = 'rgba(17,26,43,.35)';
	c.lineWidth = 1;
	for (let i = 0; i < 3; i++) {
		const px = x - dir * (r + 4 + i * 8);
		const pr = 4.5 - i * 1.2;
		c.beginPath();
		c.arc(px, y - 3 - i * 2, pr, 0, Math.PI * 2);
		c.fill();
		c.stroke();
	}
	// lumpy outline: a circle with soft bumps that turn with the roll
	const lumps = 9;
	const path = () => {
		c.beginPath();
		for (let i = 0; i <= lumps * 4; i++) {
			const a = (i / (lumps * 4)) * Math.PI * 2;
			const bump = 1 + 0.07 * Math.max(0, Math.sin(a * lumps + rot * 3));
			const px = x + Math.cos(a) * r * bump;
			const py = cy + Math.sin(a) * r * bump;
			if (i === 0) c.moveTo(px, py);
			else c.lineTo(px, py);
		}
		c.closePath();
	};
	path();
	c.fillStyle = '#ffffff';
	c.fill();
	c.save();
	path();
	c.clip();
	// blue shade on the lower right, like the shaded snow in the art
	c.fillStyle = '#c6dcf1';
	ell(c, x + r * 0.45, cy + r * 0.45, r * 0.95, r * 0.8);
	// packed snow seams that rotate as it rolls
	c.strokeStyle = 'rgba(70,110,160,.55)';
	c.lineWidth = 1.3;
	c.lineCap = 'round';
	for (let i = 0; i < 3; i++) {
		const a = rot + i * 2.1;
		const sx = x + Math.cos(a) * r * 0.5;
		const sy = cy + Math.sin(a) * r * 0.5;
		c.beginPath();
		c.arc(sx, sy, r * 0.28, a, a + 1.6);
		c.stroke();
	}
	c.restore();
	path();
	c.lineWidth = 2;
	c.strokeStyle = INK;
	c.lineJoin = 'round';
	c.stroke();
	// highlight
	c.strokeStyle = 'rgba(255,255,255,1)';
	c.lineWidth = 2;
	c.beginPath();
	c.arc(x, cy, r * 0.72, Math.PI * 1.1, Math.PI * 1.4);
	c.stroke();
}

// ---------- jump pad: trampoline ----------

export interface TrampolinePalette {
	rim: string;
	rimDark: string;
	mat: string;
	ring: string;
}

/** Colour options for the trampoline's padded rim and mat. */
export const TRAMPOLINE_COLORS: Record<'yellow' | 'green', TrampolinePalette> = {
	yellow: { rim: '#ffcf3a', rimDark: '#d99a1e', mat: '#1f2d47', ring: 'rgba(255,224,120,.6)' },
	green: { rim: '#22a83a', rimDark: '#14802a', mat: '#1f2d47', ring: 'rgba(98,182,255,.55)' },
};

/**
 * A round trampoline seen at an angle: green padded rim, dark bouncy mat, springs around the edge and
 * short legs. The mat sags and springs back when Lofi bounces (`used`). Same footprint as the old ramp.
 */
export function drawTrampoline(
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	t: number,
	used = false,
	seed = 0,
	pal: TrampolinePalette = TRAMPOLINE_COLORS.yellow,
) {
	c.save();
	c.translate(x, y);
	const cy = -9;
	const rx = 31;
	const ry = 11;
	// a gentle idle wobble, and a deeper boing right after a bounce
	const wob = reduceMotion ? 0 : Math.sin(t * 5 + seed) * 0.6;
	const sag = used ? 3.2 * Math.max(0, Math.sin(t * 14 + seed)) : 0;
	c.fillStyle = 'rgba(60,110,160,.22)';
	ell(c, 0, 6, 34, 5);
	// legs
	c.lineCap = 'round';
	for (const lx of [-22, -8, 8, 22]) {
		c.strokeStyle = INK;
		c.lineWidth = 4;
		c.beginPath();
		c.moveTo(lx, cy + 4);
		c.lineTo(lx * 1.08, 5);
		c.stroke();
		c.strokeStyle = '#5e6f86';
		c.lineWidth = 2;
		c.stroke();
	}
	// padded rim
	c.beginPath();
	c.ellipse(0, cy, rx + 3, ry + 3, 0, 0, Math.PI * 2);
	c.fillStyle = pal.rim;
	c.fill();
	c.lineWidth = 2;
	c.strokeStyle = INK;
	c.stroke();
	// darker front edge of the pad, so it reads as a thick ring
	c.save();
	c.beginPath();
	c.ellipse(0, cy, rx + 3, ry + 3, 0, 0, Math.PI * 2);
	c.clip();
	c.fillStyle = pal.rimDark;
	c.fillRect(-rx - 4, cy + ry - 1, rx * 2 + 8, 8);
	c.restore();
	c.beginPath();
	c.ellipse(0, cy, rx + 3, ry + 3, 0, 0, Math.PI * 2);
	c.stroke();
	// springs between pad and mat
	c.strokeStyle = '#d7dee8';
	c.lineWidth = 1.4;
	for (let i = 0; i < 16; i++) {
		const a = (i / 16) * Math.PI * 2;
		c.beginPath();
		c.moveTo(Math.cos(a) * (rx - 1), cy + Math.sin(a) * (ry - 1));
		c.lineTo(Math.cos(a) * (rx - 6), cy + Math.sin(a) * (ry - 3.5));
		c.stroke();
	}
	// the mat, dipping in the middle when bounced on
	const mrx = rx - 6;
	const mry = ry - 3.5;
	c.beginPath();
	c.ellipse(0, cy + sag * 0.4 + wob * 0.3, mrx, mry + sag * 0.3, 0, 0, Math.PI * 2);
	c.fillStyle = pal.mat;
	c.fill();
	c.lineWidth = 1.6;
	c.strokeStyle = INK;
	c.stroke();
	// mat sheen and a target ring
	c.strokeStyle = pal.ring;
	c.lineWidth = 1.5;
	c.beginPath();
	c.ellipse(0, cy + sag * 0.5, mrx * 0.5, mry * 0.5, 0, 0, Math.PI * 2);
	c.stroke();
	c.strokeStyle = 'rgba(255,255,255,.35)';
	c.lineWidth = 2;
	c.beginPath();
	c.ellipse(-4, cy - 2 + sag * 0.3, mrx * 0.7, mry * 0.55, 0, Math.PI * 1.1, Math.PI * 1.55);
	c.stroke();
	// highlight on the top of the pad
	c.strokeStyle = 'rgba(255,255,255,.6)';
	c.lineWidth = 1.6;
	c.beginPath();
	c.ellipse(0, cy, rx + 1, ry + 1, 0, Math.PI * 1.15, Math.PI * 1.5);
	c.stroke();
	label(c, 'JUMP', 0, -28, 10, '#ffffff');
	c.restore();
}
