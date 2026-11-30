export const FONT = "'Gluten', 'Arial Rounded MT Bold', 'Trebuchet MS', sans-serif";

export const COLORS = {
	night: '#0c1a33',
	night2: '#172b50',
	snow: '#f5f9ff',
	ice: '#cfe6ff',
	lofi: '#62b6ff',
	ember: '#ff8a5b',
	gold: '#ffcf5c',
	fur: '#ffffff',
	furShade: '#cfdbee',
	outline: '#111a2b',
	skin: '#5b86c9',
	skinLight: '#86aee6',
};

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const reduceMotion =
	typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function ell(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
	c.beginPath();
	c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
	c.fill();
}

export function rrect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
	c.beginPath();
	c.moveTo(x + r, y);
	c.arcTo(x + w, y, x + w, y + h, r);
	c.arcTo(x + w, y + h, x, y + h, r);
	c.arcTo(x, y + h, x, y, r);
	c.arcTo(x, y, x + w, y, r);
	c.closePath();
}

export function label(
	c: CanvasRenderingContext2D,
	text: string,
	x: number,
	y: number,
	size: number,
	fill: string,
	align: CanvasTextAlign = 'center',
	stroke: string | null = 'rgba(12,26,51,.9)',
) {
	c.font = `700 ${size}px ${FONT}`;
	c.textAlign = align;
	c.textBaseline = 'middle';
	if (stroke) {
		c.lineWidth = Math.max(3, size / 4.5);
		c.strokeStyle = stroke;
		c.lineJoin = 'round';
		c.strokeText(text, x, y);
	}
	c.fillStyle = fill;
	c.fillText(text, x, y);
}

const images = new Map<string, HTMLImageElement>();
export function img(src: string): HTMLImageElement | null {
	let im = images.get(src);
	if (!im) {
		im = new Image();
		im.src = src;
		images.set(src, im);
	}
	return im.complete && im.naturalWidth > 0 ? im : null;
}
export function preloadArt() {
	img('art/lofi-head.png');
}

/** A shaggy blob outline in the hand-drawn Lofi style. */
function furPath(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, tufts: number, seed: number) {
	c.beginPath();
	const n = tufts * 2;
	for (let i = 0; i <= n; i++) {
		const a = (i / n) * Math.PI * 2;
		const out = i % 2 === 0 ? 1.08 + 0.04 * Math.sin(seed + i * 1.7) : 0.94;
		const x = cx + Math.cos(a) * rx * out;
		const y = cy + Math.sin(a) * ry * out;
		if (i === 0) c.moveTo(x, y);
		else c.lineTo(x, y);
	}
	c.closePath();
}

function furShape(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, tufts: number, seed: number) {
	furPath(c, cx, cy, rx, ry, tufts, seed);
	c.fillStyle = COLORS.fur;
	c.fill();
	c.save();
	c.clip();
	c.fillStyle = COLORS.furShade;
	ell(c, cx + rx * 0.55, cy + ry * 0.25, rx * 0.6, ry * 0.9);
	c.restore();
	furPath(c, cx, cy, rx, ry, tufts, seed);
	c.lineWidth = 2;
	c.strokeStyle = COLORS.outline;
	c.lineJoin = 'round';
	c.stroke();
}

function skinBlob(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
	c.fillStyle = COLORS.skin;
	ell(c, x, y, rx, ry, rot);
	c.lineWidth = 2;
	c.strokeStyle = COLORS.outline;
	c.beginPath();
	c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
	c.stroke();
	c.fillStyle = COLORS.skinLight;
	ell(c, x - rx * 0.25, y - ry * 0.3, rx * 0.4, ry * 0.3, rot);
}

export interface LofiPose {
	t?: number;
	lean?: number;
	/** Raise arms: 0 = down, 1 = fully up (cheering). */
	arms?: number;
	/** Small vertical bounce. */
	bob?: boolean;
	/** Flip the head horizontally to look the other way. */
	flip?: boolean;
	/** Squash on landing, 0..1 */
	squash?: number;
	alpha?: number;
	/** Draw the ground shadow under the feet (default true). */
	shadow?: boolean;
}

/**
 * Lofi the Yeti, drawn with the feet at (x, y). At scale 1 Lofi is about 100px tall.
 * The head is the official Lofi head art; the body is drawn to match it.
 */
export function drawLofi(c: CanvasRenderingContext2D, x: number, y: number, s: number, pose: LofiPose = {}) {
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

	// legs
	for (const side of [-1, 1]) {
		c.save();
		c.translate(side * 11, -16);
		furPath(c, 0, 0, 9, 15, 6, side);
		c.fillStyle = COLORS.fur;
		c.fill();
		c.lineWidth = 2;
		c.strokeStyle = COLORS.outline;
		c.stroke();
		c.restore();
		skinBlob(c, side * 12, -3, 11, 6);
	}
	// body
	furShape(c, 0, -42, 24, 26, 11, 2);
	// arms
	for (const side of [-1, 1]) {
		c.save();
		c.translate(side * 21, -55);
		const swing = pose.bob && !reduceMotion ? Math.sin(t * 7 + side) * 0.08 : 0;
		c.rotate(side * (0.35 + arms * 2.3) + swing);
		furPath(c, 0, 14, 8, 17, 6, side * 3);
		c.fillStyle = COLORS.fur;
		c.fill();
		c.lineWidth = 2;
		c.strokeStyle = COLORS.outline;
		c.stroke();
		skinBlob(c, 0, 31, 7, 6);
		c.restore();
	}
	// head (official art)
	const head = img('art/lofi-head.png');
	const hs = 62;
	if (head) {
		c.save();
		c.translate(0, -70);
		if (pose.flip) c.scale(-1, 1);
		c.drawImage(head, -hs / 2 - 2, -hs / 2 - 4, hs, hs);
		c.restore();
	} else {
		c.fillStyle = COLORS.fur;
		ell(c, 0, -72, 26, 25);
		c.fillStyle = COLORS.skin;
		ell(c, 4, -70, 16, 13);
	}
	c.restore();
}

/** Ambient snowfall shared by both games. Positions are stored as fractions of the view so it fills any size. */
export class Snowfall {
	private flakes = Array.from({ length: 320 }, () => ({
		x: Math.random(),
		y: Math.random(),
		r: rand(0.8, 2.4),
		s: rand(18, 55),
		d: rand(0, 6),
	}));

	draw(c: CanvasRenderingContext2D, t: number, dt: number, extraVy: number, color: string, w = 360, h = 540) {
		c.fillStyle = color;
		// keep the same number of flakes per area as the original 360 by 540 view
		const n = Math.min(this.flakes.length, Math.round((70 * w * h) / (360 * 540)));
		for (let i = 0; i < n; i++) {
			const f = this.flakes[i];
			f.y += ((f.s + extraVy) * dt) / h;
			f.x += (Math.sin(t + f.d) * 12 * dt) / w;
			if (f.y > 1.01) {
				f.y = -0.01;
				f.x = Math.random();
			}
			if (f.y < -0.01) {
				f.y = 1.01;
				f.x = Math.random();
			}
			if (f.x < -0.01) f.x = 1.01;
			if (f.x > 1.01) f.x = -0.01;
			c.beginPath();
			c.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
			c.fill();
		}
	}
}

/** Euclidean modulo: always in [0, m). */
export const mod = (v: number, m: number) => ((v % m) + m) % m;

export interface FloatText {
	txt: string;
	x: number;
	y: number;
	col: string;
	life: number;
	size: number;
}

export function updateTexts(texts: FloatText[], dt: number) {
	for (const tx of texts) {
		tx.y -= 36 * dt;
		tx.life -= dt;
	}
	return texts.filter((tx) => tx.life > 0);
}

export function drawTexts(c: CanvasRenderingContext2D, texts: FloatText[]) {
	for (const tx of texts) {
		c.globalAlpha = clamp(tx.life / 0.5, 0, 1);
		label(c, tx.txt, tx.x, tx.y, tx.size, tx.col);
	}
	c.globalAlpha = 1;
}
