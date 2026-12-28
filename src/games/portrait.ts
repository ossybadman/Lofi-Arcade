import { clamp, reduceMotion } from './draw';
import { drawLofi } from './lofi';
import { drawLofiTree } from './lofi-art';
import { drawMoon, drawNightSky, drawStars, makeStars } from './sky';
import { drawPatch, fillSnow, SNOW_PATCH } from './snow';

/** Lofi hops when he puts something on: up and down again in this many seconds. */
export const HOP = 0.4;

/** The picture of Lofi in the account menu: a clear night, snow, and him in what he wears. */
export class Portrait {
	private stars = makeStars(34);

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

		const ground = new Path2D();
		ground.moveTo(-2, h + 2);
		for (let at = -2; at <= w + 4; at += 6) ground.lineTo(at, snow(at));
		ground.lineTo(w + 4, h + 2);
		ground.closePath();
		fillSnow(c, ground);
		c.fillStyle = SNOW_PATCH;
		drawPatch(c, w * 0.14, foot + 4 * s, w * 0.09);
		drawPatch(c, w * 0.88, foot + 1 * s, w * 0.08);

		const k2 = clamp(since / HOP, 0, 1);
		const breath = reduceMotion ? 0 : Math.sin(t * 2.1);
		// he pushes off, flies, and goes down a little when he lands
		const land = since > HOP && since < HOP + 0.18 ? Math.sin(((since - HOP) / 0.18) * Math.PI) : 0;
		drawLofi(c, x, foot, s, { up: reduceMotion ? 0 : 4 * k2 * (1 - k2) * 9 * s, squash: breath * 0.05 + land * 0.5, t });
	}
}
