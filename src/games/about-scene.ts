import { drawMoon, drawNightSky, drawStars, makeStars } from './sky';
import { drawPatch, fillSnow, SNOW_EDGE, SNOW_PATCH } from './snow';

/** The snow fills this much of the bottom, in pixels. The card's own wave covers its foot. */
const DEEP = 50;
/** Where the soft patches are: across, as a part of the width, and how far under the top of the snow's room. */
const PATCHES = [[0.36, 28, 8], [0.6, 36, 7], [0.93, 31, 8]];
const stars = makeStars(16);

/** The night on top of the About card: the sky of the games, and the snow Lofi stands on. */
export function drawAboutScene(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
	const [mx, my] = [w - 41, 33];
	drawNightSky(c, w, h);
	// all of them above the title, and none right beside the moon
	drawStars(c, stars, t, (s) => {
		const [x, y] = [s.x * w, s.y * h * 0.42];
		return [x, y, Math.hypot(x - mx, y - my) < 28 ? 0 : 1];
	});
	c.save();
	c.translate(mx, my);
	c.scale(0.5, 0.5);
	drawMoon(c, 0, 0);
	c.restore();

	const [k, top] = [w / 340, h - DEEP + 1];
	const ridge = new Path2D();
	ridge.moveTo(0, top + 30);
	ridge.bezierCurveTo(60 * k, top + 10, 110 * k, top + 14, 170 * k, top + 26);
	ridge.bezierCurveTo(230 * k, top + 38, 280 * k, top + 40, w, top + 18);
	const snow = new Path2D(ridge);
	snow.lineTo(w, h);
	snow.lineTo(0, h);
	snow.closePath();
	fillSnow(c, snow);
	c.save();
	c.clip(snow);
	c.fillStyle = SNOW_PATCH;
	for (const [at, down, size] of PATCHES) drawPatch(c, at * w, top + down, size);
	c.strokeStyle = SNOW_EDGE;
	c.lineWidth = 5;
	c.stroke(ridge);
	c.restore();
}
