/** Soft clouds on the breeze: past the tower in Snowball Stack, and over the morning in Iceberg Hop. */

/** The breeze carries every cloud the same way, left to right, each at its own pace (px per second). */
const BREEZE = 10;
/** How far off screen a cloud travels before it comes back in on the other side. */
const MARGIN = 300;

interface Puff {
	dx: number;
	dy: number;
	size: number;
	phase: number;
}
/** Each cloud, a row of round puffs, bigger in the middle: across from the middle, how far down, and about half its width. */
const CLOUDS = [
	[-470, 1520, 78],
	[330, 1450, 64],
	[-210, 1350, 60],
	[540, 1300, 86],
	[-560, 1230, 70],
	[190, 1190, 74],
	[-330, 1100, 92],
	[430, 1060, 80],
].map(([x, depth, w], i) => {
	/** A fixed sequence, so the clouds look the same on every screen and every run. */
	let s = 11 + i;
	const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
	const speed = BREEZE + r() * 8;
	const puffs = Array.from({ length: 8 }, (_, j): Puff => ({
		dx: (j / 7 - 0.5) * 1.5 + (r() - 0.5) * 0.2,
		dy: -Math.sin((j / 7) * Math.PI) * 0.25 + (r() - 0.5) * 0.1,
		size: 0.4 + Math.sin((j / 7) * Math.PI) * 0.35 + r() * 0.1,
		phase: r() * 6,
	}));
	return { x, depth, w, speed, puffs };
});
/** Puffs are drawn slim: their height for their width, and their size for the cloud's width. */
const PUFF_FLAT = 0.5;
const PUFF_SIZE = 0.45;

/** One round puff in a color ('r,g,b'): solid in the middle, with only its outer edge feathered so it looks soft but not hazy. */
function puffSprite(color: string) {
	const sprite = document.createElement('canvas');
	sprite.width = sprite.height = 128;
	const c = sprite.getContext('2d');
	if (!c) return sprite;
	const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
	for (const [at, alpha] of [[0, 1], [0.72, 1], [0.86, 0.55], [1, 0]]) g.addColorStop(at, `rgba(${color},${alpha})`);
	c.fillStyle = g;
	c.fillRect(0, 0, 128, 128);
	return sprite;
}

/** Room for the biggest cloud. */
const ROOM = { w: 260, h: 130 };

export class Clouds {
	private sprites: { top: HTMLCanvasElement; under: HTMLCanvasElement } | null = null;
	/** Where a cloud is put together before it is drawn see through. */
	private desk: HTMLCanvasElement | null = null;

	/** The color of the clouds and of their underside, as 'r,g,b'. */
	constructor(
		private top = '226,235,248',
		private under = '184,203,232',
	) {}

	/**
	 * The clouds across a view vw wide and vh tall, drifting from left to right and slowly changing shape. The first ones
	 * hang 1060 below the height from; none show farther below it than base. They fade as alpha goes from 1 to 0.
	 */
	draw(c: CanvasRenderingContext2D, vw: number, vh: number, from: number, base: number, t: number, alpha = 1) {
		const span = vw + 2 * MARGIN;
		for (const { x: cx, depth, w, speed, puffs } of CLOUDS) {
			const x = (((cx + vw / 2 + t * speed + MARGIN) % span) + span) % span - MARGIN;
			const y = from + depth;
			if (depth + 30 > base || y < -w || y - w > vh) continue;
			if (alpha < 1) this.faded(c, puffs, x, y, w, t, alpha);
			else this.cloud(c, puffs, x, y, w, t);
		}
	}

	/** A see through cloud. Its puffs overlap, so it is put together first and then drawn as one. */
	private faded(c: CanvasRenderingContext2D, puffs: Puff[], x: number, y: number, w: number, t: number, alpha: number) {
		if (!this.desk) {
			this.desk = document.createElement('canvas');
			this.desk.width = ROOM.w * 2;
			this.desk.height = ROOM.h * 2;
		}
		const d = this.desk.getContext('2d');
		if (!d) return;
		d.setTransform(2, 0, 0, 2, 0, 0);
		d.clearRect(0, 0, ROOM.w, ROOM.h);
		this.cloud(d, puffs, ROOM.w / 2, ROOM.h * 0.6, w, t);
		c.save();
		c.globalAlpha = alpha;
		c.drawImage(this.desk, x - ROOM.w / 2, y - ROOM.h * 0.6, ROOM.w, ROOM.h);
		c.restore();
	}

	/** One more of the same clouds, for something to stand on: its middle at (x, y), about twice as wide as w. */
	perch(c: CanvasRenderingContext2D, x: number, y: number, w: number, t: number) {
		this.cloud(c, CLOUDS[0].puffs, x, y, w, t);
	}

	private cloud(c: CanvasRenderingContext2D, puffs: Puff[], x: number, y: number, w: number, t: number) {
		const { top, under } = (this.sprites ??= { top: puffSprite(this.top), under: puffSprite(this.under) });
		const place = (p: Puff) => {
			const s = w * p.size * PUFF_SIZE * (1 + 0.1 * Math.sin(t * 0.35 + p.phase));
			return [x + p.dx * w + Math.sin(t * 0.25 + p.phase) * 5 - s, y + p.dy * w * PUFF_FLAT - s * PUFF_FLAT, s * 2, s * 2 * PUFF_FLAT];
		};
		// the darker underside first, then the body over it
		for (const p of puffs) {
			const [a, b, pw, ph] = place(p);
			c.drawImage(under, a, b + ph * 0.18, pw, ph);
		}
		for (const p of puffs) {
			const [a, b, pw, ph] = place(p);
			c.drawImage(top, a, b, pw, ph);
		}
	}
}
