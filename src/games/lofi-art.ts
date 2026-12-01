/**
 * Slope art in the style of the Lofi the Yeti illustrations: thick dark outlines, flat fills,
 * one darker shade per shape, and drooping snow caps.
 */
import { COLORS, ell, img, label, reduceMotion, type LofiPose } from './draw';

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
 * Green skis under Lofi's feet at (x, y), pointing down the slope toward the viewer. Drawn before Lofi.
 * `lean` tilts them with Lofi's carve; `air` lifts the tips while jumping.
 */
export function drawSkis(c: CanvasRenderingContext2D, x: number, y: number, lean: number, air = false) {
	c.save();
	c.translate(x, y);
	c.rotate(lean * 0.6);
	for (const side of [-1, 1]) {
		c.save();
		c.translate(side * 7, 0);
		c.rotate(side * -0.06 + lean * 0.25);
		// ski: tail tucked behind the foot, long body toward the viewer, curled tip
		const len = air ? 15 : 19;
		c.beginPath();
		c.moveTo(-3.2, -6);
		c.lineTo(3.2, -6);
		c.lineTo(3.6, len - 4);
		c.quadraticCurveTo(3.8, len + 2, 0, len + 3);
		c.quadraticCurveTo(-3.8, len + 2, -3.6, len - 4);
		c.closePath();
		c.fillStyle = '#22a83a';
		c.fill();
		c.save();
		c.clip();
		c.fillStyle = '#14802a';
		c.fillRect(0.8, -8, 4, len + 12);
		c.fillStyle = 'rgba(255,255,255,.45)';
		c.fillRect(-2.2, -5, 1.1, len - 4);
		c.restore();
		c.lineWidth = 1.4;
		c.strokeStyle = INK;
		c.stroke();
		c.restore();
	}
	c.restore();
}

/** Ski poles from Lofi's hands down to the snow. Drawn after Lofi so they sit in front of the hands. */
export function drawPoles(c: CanvasRenderingContext2D, x: number, y: number, s: number, lean: number, plant = 0) {
	c.save();
	c.translate(x, y);
	c.rotate(lean);
	for (const side of [-1, 1]) {
		const hx = side * 15 * s;
		const hy = -33 * s;
		const tx = side * (24 + plant * 4) * s;
		const ty = 6 * s;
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
const FUR_SHADE = '#dbe3ee';
const SKIN = '#6497d6';
const SKIN_DARK = '#4a7bbf';

/** A spiky fur outline: alternating long and short points, like the hand drawn fur in the art. */
function spikyPath(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, tufts: number, seed: number) {
	c.beginPath();
	const n = tufts * 2;
	for (let i = 0; i <= n; i++) {
		const a = (i / n) * Math.PI * 2;
		const out = i % 2 === 0 ? 1.13 + 0.06 * Math.sin(seed * 3 + i * 2.3) : 0.9;
		const px = cx + Math.cos(a) * rx * out;
		const py = cy + Math.sin(a) * ry * out;
		if (i === 0) c.moveTo(px, py);
		else c.lineTo(px, py);
	}
	c.closePath();
}

/** Fur shape with a grey shaded right side and an ink outline. */
function furBlob(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, tufts: number, seed: number) {
	spikyPath(c, cx, cy, rx, ry, tufts, seed);
	c.fillStyle = FUR;
	c.fill();
	c.save();
	c.clip();
	c.fillStyle = FUR_SHADE;
	ell(c, cx + rx * 0.6, cy + ry * 0.2, rx * 0.55, ry * 0.95);
	c.restore();
	spikyPath(c, cx, cy, rx, ry, tufts, seed);
	c.lineWidth = 2;
	c.strokeStyle = INK;
	c.lineJoin = 'miter';
	c.stroke();
}

/** Blue hand: a mitten with a thumb, like the gloves in the art. */
function hand(c: CanvasRenderingContext2D, x: number, y: number, side: number) {
	c.fillStyle = SKIN;
	c.beginPath();
	c.ellipse(x, y, 7, 6.5, 0, 0, Math.PI * 2);
	c.fill();
	c.lineWidth = 2;
	c.strokeStyle = INK;
	c.stroke();
	// thumb
	c.beginPath();
	c.ellipse(x - side * 6, y - 2, 3, 2.4, side * 0.6, 0, Math.PI * 2);
	c.fill();
	c.stroke();
	// finger creases
	c.lineWidth = 1.2;
	c.beginPath();
	c.moveTo(x - 2.5, y + 2);
	c.lineTo(x - 2.5, y + 5.5);
	c.moveTo(x + 1, y + 2.5);
	c.lineTo(x + 1, y + 6);
	c.stroke();
}

/** Blue foot with three toes. */
function foot(c: CanvasRenderingContext2D, x: number, y: number, side: number) {
	c.fillStyle = SKIN;
	c.beginPath();
	c.ellipse(x, y, 12, 6, 0, 0, Math.PI * 2);
	c.fill();
	c.lineWidth = 2;
	c.strokeStyle = INK;
	c.stroke();
	c.fillStyle = SKIN_DARK;
	c.beginPath();
	c.ellipse(x + side * 3, y + 1.5, 6, 2.5, 0, 0, Math.PI * 2);
	c.fill();
	for (let i = 0; i < 3; i++) {
		const tx = x - side * 2 + (i - 1) * 5 * side + side * 6;
		c.fillStyle = SKIN;
		c.beginPath();
		c.arc(tx, y + 4.5, 2.4, 0, Math.PI * 2);
		c.fill();
		c.lineWidth = 1.2;
		c.stroke();
	}
}

/**
 * Lofi the Yeti in the art style, feet at (x, y). Same pose options and size as drawLofi, so it can
 * replace it directly. The head is the official Lofi head art.
 */
export function drawLofiArt(c: CanvasRenderingContext2D, x: number, y: number, s: number, pose: LofiPose = {}) {
	const t = pose.t ?? 0;
	const arms = pose.arms ?? 0;
	const squash = pose.squash ?? 0;
	c.save();
	c.globalAlpha = pose.alpha ?? 1;
	c.translate(x, y);
	if (pose.shadow !== false) {
		c.fillStyle = 'rgba(20,45,90,.22)';
		ell(c, 0, 0, 30 * s, 7 * s);
	}
	if (pose.lean) c.rotate(pose.lean);
	c.scale(s * (1 + squash * 0.12), s * (1 - squash * 0.15));
	if (pose.bob && !reduceMotion) c.translate(0, Math.sin(t * 7) * 1.5);

	// legs, knees slightly bent like the skiing pose
	for (const side of [-1, 1]) furBlob(c, side * 11, -17, 9.5, 15, 7, side + 4);
	for (const side of [-1, 1]) foot(c, side * 12, -3, side);
	// body
	furBlob(c, 0, -43, 24, 26, 13, 2);
	// chest fur strokes
	c.strokeStyle = 'rgba(17,26,43,.45)';
	c.lineWidth = 1.2;
	c.beginPath();
	c.moveTo(-6, -50);
	c.lineTo(-3, -44);
	c.lineTo(0, -50);
	c.lineTo(3, -44);
	c.lineTo(6, -50);
	c.stroke();
	// arms
	for (const side of [-1, 1]) {
		c.save();
		c.translate(side * 21, -56);
		const swing = pose.bob && !reduceMotion ? Math.sin(t * 7 + side) * 0.08 : 0;
		c.rotate(side * (0.35 + arms * 2.3) + swing);
		furBlob(c, 0, 14, 8.5, 17, 7, side * 3 + 1);
		hand(c, 0, 31, side);
		c.restore();
	}
	// fur collar under the head
	furBlob(c, 0, -62, 17, 7, 9, 7);
	// head (official art)
	const head = img('art/lofi-head.png');
	const hs = 62;
	if (head) {
		c.save();
		c.translate(0, -71);
		if (pose.flip) c.scale(-1, 1);
		c.drawImage(head, -hs / 2 - 2, -hs / 2 - 4, hs, hs);
		c.restore();
	} else {
		c.fillStyle = FUR;
		ell(c, 0, -73, 26, 25);
		c.fillStyle = SKIN;
		ell(c, 4, -71, 16, 13);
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

/**
 * The coin magnet: a snow globe on a purple base with Sui coins swirling inside.
 * Drawn centred on the glass; `s` scales it (1 is pickup size on the slope).
 */
export function drawSnowGlobe(c: CanvasRenderingContext2D, x: number, y: number, s: number, t: number) {
	c.save();
	c.translate(x, y);
	c.scale(s, s);
	c.lineJoin = 'round';
	// base
	c.fillStyle = '#7b5cff';
	c.strokeStyle = '#111a2b';
	c.lineWidth = 1.6;
	c.beginPath();
	c.moveTo(-9, 8);
	c.lineTo(9, 8);
	c.lineTo(11, 13);
	c.lineTo(-11, 13);
	c.closePath();
	c.fill();
	c.stroke();
	// glass
	c.fillStyle = 'rgba(207,230,255,.8)';
	c.beginPath();
	c.arc(0, -2, 11, 0, Math.PI * 2);
	c.fill();
	c.stroke();
	// snow settled at the bottom of the glass
	c.fillStyle = '#ffffff';
	c.beginPath();
	c.ellipse(0, 6, 8, 2.4, 0, Math.PI, 0, true);
	c.fill();
	// the coin vortex
	for (let i = 0; i < 4; i++) {
		const a = t * 3 + (i * Math.PI) / 2;
		const r = 5 + Math.sin(t * 2 + i) * 1.5;
		c.fillStyle = '#4da2ff';
		c.beginPath();
		c.arc(Math.cos(a) * r, -2 + Math.sin(a) * r * 0.6, 2, 0, Math.PI * 2);
		c.fill();
	}
	// glass shine
	c.strokeStyle = 'rgba(255,255,255,.9)';
	c.lineWidth = 1.4;
	c.beginPath();
	c.arc(0, -2, 8, Math.PI * 1.1, Math.PI * 1.45);
	c.stroke();
	c.restore();
}
