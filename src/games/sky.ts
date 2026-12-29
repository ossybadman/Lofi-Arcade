import { ell, rand, reduceMotion, roundLight } from './draw';
import { area, layGrain } from './snow';

/** The clear night over Snowball Stack, the one Iceberg Hop starts in: navy up high, blue down at the horizon. `seen` is how far down it has its grain. */
export function drawNightSky(c: CanvasRenderingContext2D, vw: number, horizon: number, seen = horizon + 40) {
	const g = c.createLinearGradient(0, 0, 0, horizon);
	g.addColorStop(0, '#071330');
	g.addColorStop(1, '#22508e');
	c.fillStyle = g;
	c.fillRect(0, 0, vw, horizon + 40);
	if (seen > 0) layGrain(c, area(0, 0, vw, seen));
}

/** A star: its place as fractions of the sky, so it fills any window size, its size, and the phase and pace of its twinkle. */
export interface Star {
	x: number;
	y: number;
	r: number;
	tw: number;
	sp: number;
}
export const makeStars = (count: number): Star[] =>
	Array.from({ length: count }, () => ({ x: rand(0, 1), y: rand(0, 1), r: rand(0.5, 1.5), tw: rand(0, 6), sp: rand(0.6, 1.5) }));

/** Draw stars, each where the game places it, and as bright as it says: 1 at night, less on the way to morning. */
export function drawStars(c: CanvasRenderingContext2D, stars: Star[], t: number, place: (star: Star) => [x: number, y: number, bright?: number]) {
	const tt = reduceMotion ? 0 : t;
	c.fillStyle = '#ffffff';
	for (const s of stars) {
		const [x, y, bright = 1] = place(s);
		if (!bright) continue;
		// each star fades almost out and back in at its own pace, so they never pulse together
		const w = 0.5 + 0.5 * Math.sin(tt * s.sp + s.tw);
		c.globalAlpha = (0.5 + s.r * 0.3) * (0.08 + 0.92 * w) * bright;
		ell(c, x, y, s.r, s.r);
	}
	c.globalAlpha = 1;
}

/** A full moon with a soft glow and three faint marks. */
export function drawMoon(c: CanvasRenderingContext2D, x: number, y: number) {
	const r = 30;
	c.fillStyle = roundLight(c, x, y, r * 0.9, r * 1.9, 'rgba(220,234,255,.1)', 'rgba(220,234,255,0)');
	c.fillRect(x - r * 1.9, y - r * 1.9, r * 3.8, r * 3.8);
	c.fillStyle = '#d3deee';
	ell(c, x, y, r, r);
	c.fillStyle = 'rgba(150,168,198,.35)';
	ell(c, x - 9, y - 6, 7, 6);
	ell(c, x + 10, y + 8, 5, 4);
	ell(c, x + 6, y - 13, 3.5, 3);
}
