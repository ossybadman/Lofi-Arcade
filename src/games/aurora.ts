import { reduceMotion } from './draw';

/** The aurora is drawn small, one pixel for every few on screen, then stretched over the sky, which keeps it soft and cheap. */
const PIXEL = 3;
const HEIGHT = 340;
/** It moves so slowly that repainting it 20 times a second looks smooth, which spares phones. */
const REPAINT = 1 / 20;

/** The curtains, the far one first: where the lower edge hangs, how tall the rays are, how bright, and their colors from the top down. */
const CURTAINS = [
	{ y: 150, tall: 140, bright: 0.32, shift: 280, colors: ['120,110,255', '80,150,255', '95,215,235'] },
	{ y: 214, tall: 190, bright: 0.72, shift: 0, colors: ['150,110,255', '50,220,180', '135,252,192'] },
];

/** One ray of light: brightest near its lower end, fading out upwards. */
function makeRay([top, middle, low]: string[]) {
	const ray = document.createElement('canvas');
	ray.width = 1;
	ray.height = 64;
	const c = ray.getContext('2d');
	if (!c) return ray;
	const g = c.createLinearGradient(0, 0, 0, 64);
	g.addColorStop(0, `rgba(${top},0)`);
	g.addColorStop(0.32, `rgba(${top},.17)`);
	g.addColorStop(0.64, `rgba(${middle},.42)`);
	g.addColorStop(0.87, `rgba(${low},.9)`);
	g.addColorStop(0.93, `rgba(${low},.62)`);
	g.addColorStop(1, `rgba(${low},0)`);
	c.fillStyle = g;
	c.fillRect(0, 0, 1, 64);
	return ray;
}

/** Northern lights: curtains of thin rays that sway slowly and fold back over themselves, brightest along the folds. */
export class Aurora {
	private small: HTMLCanvasElement | null = null;
	private rays: HTMLCanvasElement[] = [];
	private painted = -1;

	/** Draw it across the top of a view vw wide, down to the height bottom. It dims around moonX, so the moon stays clear. */
	draw(c: CanvasRenderingContext2D, vw: number, bottom: number, moonX: number, time: number) {
		if (bottom <= 0) return;
		const t = reduceMotion ? 0 : time;
		// one pixel wider than the view on each side, so its own edges never show
		const w = Math.ceil(vw / PIXEL) + 2;
		const h = Math.ceil(HEIGHT / PIXEL);
		const small = (this.small ??= document.createElement('canvas'));
		if (small.width !== w || Math.abs(t - this.painted) >= REPAINT) {
			small.width = w;
			small.height = h;
			this.paint(small, vw, moonX, t);
			this.painted = t;
		}
		c.save();
		c.beginPath();
		c.rect(0, 0, vw, bottom);
		c.clip();
		c.globalCompositeOperation = 'screen';
		c.imageSmoothingQuality = 'high';
		// twice, a little apart, which softens the rays
		c.globalAlpha = 0.55;
		for (const side of [-2, 2]) c.drawImage(small, side - PIXEL, 0, w * PIXEL, h * PIXEL);
		c.restore();
	}

	private paint(small: HTMLCanvasElement, vw: number, moonX: number, t: number) {
		const s = small.getContext('2d');
		if (!s) return;
		if (!this.rays.length) this.rays = CURTAINS.map((curtain) => makeRay(curtain.colors));
		s.globalCompositeOperation = 'lighter';
		CURTAINS.forEach(({ y, tall, bright, shift }, i) => {
			for (let along = -160; along < vw + 160; along += PIXEL) {
				const q = along + shift;
				const turn = q / 92 + t * 0.1;
				const ripple = q / 37 - t * 0.16;
				// the curtain swings from side to side, so in places it doubles back over itself
				const x = along + 62 * Math.sin(turn) + 22 * Math.sin(ripple);
				const spread = Math.abs(1 + (62 / 92) * Math.cos(turn) + (22 / 37) * Math.cos(ripple));
				const low = y + 40 * Math.sin(q / 230 + t * 0.05) + 15 * Math.cos(turn) + 6 * Math.sin(q / 53 + t * 0.1);
				const beam = 0.5 + 0.5 * Math.sin(q / 10 + 2.8 * Math.sin(q / 47 + t * 0.15) + t * 0.5);
				const fine = 0.5 + 0.5 * Math.sin(q / 4.6 - t * 0.6 + 3 * Math.sin(q / 31));
				const patch = 0.5 + 0.5 * Math.sin(q / 235 - t * 0.07 + shift / 170);
				const up = tall * (0.72 + 0.2 * Math.sin(q / 120 + t * 0.12) + 0.28 * beam);
				const nearMoon = Math.exp(-(((x - moonX) / 120) ** 2));
				s.globalAlpha =
					bright *
					(0.2 + 0.8 * patch * patch * (3 - 2 * patch)) *
					(0.36 + 0.5 * beam * beam + 0.14 * fine) *
					// folds pile up many rays, so each one there is fainter
					(0.1 + 0.9 * Math.min(1, spread)) *
					(1 - 0.7 * nearMoon);
				const wide = Math.max(1, spread) + 0.7;
				s.drawImage(this.rays[i], x / PIXEL + 1 - wide / 2, (low - up) / PIXEL, wide, (up * 1.07) / PIXEL);
			}
		});
	}
}
