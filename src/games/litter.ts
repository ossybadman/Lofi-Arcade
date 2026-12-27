/** What Lofi clears from the sea in Iceberg Hop: plastic bottles, and the glints the clean water leaves. */
import { clamp, COLORS, reduceMotion, rrect } from './draw';

/** A plastic bottle, its middle at (x, y), about 30 tall at s = 1. */
export function drawBottle(c: CanvasRenderingContext2D, x: number, y: number, s: number, turn = 0) {
	const outline = () => {
		c.beginPath();
		c.moveTo(-5.5, 15);
		c.quadraticCurveTo(-6.8, 15, -6.8, 13);
		c.lineTo(-6.8, -2);
		c.quadraticCurveTo(-6.8, -6, -3, -8.5);
		c.lineTo(-2.6, -11);
		c.lineTo(2.6, -11);
		c.lineTo(3, -8.5);
		c.quadraticCurveTo(6.8, -6, 6.8, -2);
		c.lineTo(6.8, 13);
		c.quadraticCurveTo(6.8, 15, 5.5, 15);
		c.closePath();
	};
	c.save();
	c.translate(x, y);
	c.rotate(turn);
	c.scale(s, s);
	outline();
	c.fillStyle = '#d9f1fb';
	c.fill();
	c.save();
	c.clip();
	// its shaded side, the label, and one streak of light
	c.fillStyle = '#a9d6ea';
	c.fillRect(2.6, -12, 6, 30);
	c.fillStyle = '#4da2ff';
	c.fillRect(-8, 0, 16, 7);
	c.fillStyle = '#2f7fd8';
	c.fillRect(2.6, 0, 6, 7);
	c.fillStyle = 'rgba(255,255,255,.95)';
	c.fillRect(-4.8, -3, 1.7, 16);
	c.restore();
	outline();
	c.strokeStyle = COLORS.outline;
	c.lineJoin = 'round';
	c.lineWidth = 1.6;
	c.stroke();
	rrect(c, -3.4, -15.2, 6.8, 4.6, 1.4);
	c.fillStyle = COLORS.ember;
	c.fill();
	c.lineWidth = 1.4;
	c.stroke();
	c.restore();
}

/** A four pointed glint. */
export function drawGlint(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
	c.fillStyle = '#ffffff';
	c.beginPath();
	c.moveTo(x, y - r);
	c.quadraticCurveTo(x, y, x + r, y);
	c.quadraticCurveTo(x, y, x, y + r);
	c.quadraticCurveTo(x, y, x - r, y);
	c.quadraticCurveTo(x, y, x, y - r);
	c.fill();
}

/** Bottles adrift, in two rows in front of the ice: how far below the horizon, how much faster than the ice they pass, and how far apart. */
const ROWS = [
	{ from: 26, to: 44, pace: 1, step: 250 },
	{ from: 58, to: 84, pace: 1.12, step: 290 },
];
/** Always the same number between 0 and 1 for the same n. */
const pick = (n: number) => {
	const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
	return v - Math.floor(v);
};

/**
 * The bottles adrift across a view vw wide, with the sea at this height. Left of clean, where Lofi has been, a glint takes
 * the place of each. The more the morning has come (0 to 1), the fewer are left.
 */
export function drawAdrift(c: CanvasRenderingContext2D, vw: number, sea: number, camX: number, clean: number, morning: number, t: number) {
	const tt = reduceMotion ? 0 : t;
	c.save();
	ROWS.forEach(({ from, to, pace, step }, row) => {
		const cam = camX * pace;
		for (let i = Math.floor((cam - 40) / step) - 1; i * step < cam + vw + 40; i++) {
			const [a, b, d] = [0, 1, 2].map((k) => pick(i * 6 + row * 3 + k));
			const x = (i + a * 0.75) * step - cam;
			if (x < -30 || x > vw + 30) continue;
			const y = sea + from + b * (to - from);
			const done = clamp((clean + 20 - x) / 40, 0, 1);
			const there = (1 - done) * clamp((d + 0.13 - morning * 1.15) * 8, 0, 1);
			if (there > 0) {
				// half under: only what is above the surface shows, with a line of water in front of it
				const rise = Math.sin(tt * 1.5 + d * 9) * 1.4;
				c.globalAlpha = there;
				c.save();
				c.beginPath();
				c.rect(x - 24, y - 40, 48, 43);
				c.clip();
				drawBottle(c, x, y + rise, 1, (d < 0.5 ? -1 : 1) * (0.7 + a * 0.5) + Math.sin(tt * 1.1 + a * 9) * 0.07);
				c.restore();
				c.strokeStyle = 'rgba(214,236,250,.75)';
				c.lineWidth = 1.6;
				c.lineCap = 'round';
				c.beginPath();
				c.moveTo(x - 17, y + 3);
				c.quadraticCurveTo(x, y + 6, x + 17, y + 3);
				c.stroke();
			}
			if (done > 0) {
				const shine = 0.5 + 0.5 * Math.sin(tt * 1.7 + d * 20);
				c.globalAlpha = done * (0.25 + 0.7 * shine);
				drawGlint(c, x, y, (4 + b * 3) * (0.55 + 0.45 * shine));
			}
		}
	});
	c.restore();
}
