import type { GameState } from './types';

export const FONT = "'Gluten', 'Arial Rounded MT Bold', 'Trebuchet MS', sans-serif";

export const COLORS = {
	night: '#0c1a33',
	night2: '#172b50',
	snow: '#f5f9ff',
	ice: '#cfe6ff',
	lofi: '#62b6ff',
	ember: '#ff8a5b',
	/** the running score, on every game and the end screen (--score in styles.css); gold is for the best */
	score: '#8ad4ff',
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

/** In a narrow window the logo and buttons on the menu and end screen sit where the score goes. Same query as in styles.css. */
const NARROW = '(max-width: 720px), (max-width: 840px) and (orientation: portrait)';
const narrow = typeof window !== 'undefined' ? window.matchMedia?.(NARROW) : undefined;
/** Whether to draw the score at the top. A narrow window only shows it during a run; the end screen has its own. */
export const showsScore = (state: GameState) => !narrow?.matches || (state !== 'idle' && state !== 'over');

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
	/** Standing on skis: feet stay planted on the skis instead of walking. */
	ski?: boolean;
	/** Bend the knees and lower the body, 0..1 (a full ski tuck at 1). */
	crouch?: number;
	/** Raise one arm for balance, -1..1: negative lifts the left arm, positive the right. */
	reach?: number;
	/** Turning on skis, -1..1 (negative left): both knees and both feet point the way of the turn. */
	turn?: number;
	alpha?: number;
	/** Draw the ground shadow under the feet (default true). */
	shadow?: boolean;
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
