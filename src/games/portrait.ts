import { clamp, ell, rand, reduceMotion } from './draw';
import { drawLofi } from './lofi';
import { drawLofiTree } from './lofi-art';
import { drawMoon, drawNightSky, drawStars, makeStars } from './sky';

/** Lofi hops when he puts something on: up and down again in this many seconds. */
export const HOP = 0.4;

/** A small tile of light and dark specks, the fine grain of snow. */
function grain() {
	const tile = document.createElement('canvas');
	tile.width = tile.height = 120;
	const g = tile.getContext('2d');
	for (let i = 0; g && i < 1400; i++) {
		g.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${rand(0.08, 0.2).toFixed(3)})` : `rgba(80,104,146,${rand(0.05, 0.12).toFixed(3)})`;
		const s = Math.random() < 0.85 ? 1 : 2;
		g.fillRect(Math.floor(rand(0, 120)), Math.floor(rand(0, 120)), s, s);
	}
	return tile;
}

/** The picture of Lofi in the account menu: a clear night, snow, and him in what he wears. */
export class Portrait {
	private stars = makeStars(34);
	private specks: CanvasPattern | null | undefined;

	/** Fills a picture w wide and h high. `since` is how many seconds ago he put something on or took it off. */
	draw(c: CanvasRenderingContext2D, w: number, h: number, t: number, since: number) {
		// room for a hat, a hop and a cape
		const s = Math.min((h * 0.86) / 146, (w * 0.9) / 98);
		const [x, foot] = [w / 2, h - Math.max(9 * s, h * 0.125)];
		const snow = (at: number) => foot - (9 + Math.sin(at / 58 + 1.1) * 3.4 + Math.sin(at / 21) * 0.9) * Math.min(1.6, s);

		drawNightSky(c, w, foot);
		drawStars(c, this.stars, t, (star) => [star.x * w, star.y * foot * 0.72]);
		const k = clamp(h / 420, 0.5, 0.78);
		c.save();
		c.translate(w - 52 * k, 50 * k);
		c.scale(k, k);
		drawMoon(c, 0, 0);
		c.restore();
		for (const [at, size] of [[0.07, 0.62], [0.95, 0.74], [0.84, 0.46]]) drawLofiTree(c, w * at, snow(w * at) + 4, size * Math.min(1, s * 0.8));

		c.beginPath();
		c.moveTo(-2, h + 2);
		for (let at = -2; at <= w + 4; at += 6) c.lineTo(at, snow(at));
		c.lineTo(w + 4, h + 2);
		c.closePath();
		c.fillStyle = '#e8f1fc';
		c.fill();
		if (this.specks === undefined) this.specks = c.createPattern(grain(), 'repeat');
		if (this.specks) {
			c.fillStyle = this.specks;
			c.fill();
		}
		c.fillStyle = 'rgba(140,160,195,.2)';
		ell(c, w * 0.14, foot + 5 * s, w * 0.13, 3 * s);
		ell(c, w * 0.9, foot + 1 * s, w * 0.12, 2.4 * s);

		const k2 = clamp(since / HOP, 0, 1);
		const breath = reduceMotion ? 0 : Math.sin(t * 2.1);
		// he pushes off, flies, and goes down a little when he lands
		const land = since > HOP && since < HOP + 0.18 ? Math.sin(((since - HOP) / 0.18) * Math.PI) : 0;
		drawLofi(c, x, foot, s, { up: reduceMotion ? 0 : 4 * k2 * (1 - k2) * 9 * s, squash: breath * 0.05 + land * 0.5, t });
	}
}
