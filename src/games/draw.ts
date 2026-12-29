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

/**
 * A round light to fill with: `inner` from its middle out to `from`, and from there into `outer`, which it reaches at `to`.
 * It starts in its middle and not with a ring: the first gradient of that kind on a page holds up the picture in Chrome.
 */
export function roundLight(c: CanvasRenderingContext2D, x: number, y: number, from: number, to: number, inner: string, outer: string) {
	const g = c.createRadialGradient(x, y, 0, x, y, to);
	g.addColorStop(0, inner);
	g.addColorStop(from / to, inner);
	g.addColorStop(1, outer);
	return g;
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
