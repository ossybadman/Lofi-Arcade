/**
 * Mount Fuji behind Snowball Stack: one very tall, symmetrical cone with a flat notched crater, a plain snow cap,
 * a small bump on the right flank (the Hoei crater) and a calm sea of cloud below its summit.
 * Everything is placed by its distance below the summit, so y = 0 is the summit and y = FUJI_HEIGHT the ground.
 */

type Point = [x: number, y: number];

export const FUJI_HEIGHT = 2400;
/** The picture runs on below the ground line: the ground sinks faster than the mountain as the camera climbs. */
const DEPTH = FUJI_HEIGHT + 100;
/** Room above the summit for the crater's notches. */
const HEADROOM = 12;

/** A fixed sequence, so the mountain looks the same on every screen and every run. */
let seed = 5;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const list = <T>(length: number, make: (i: number) => T) => Array.from({ length }, (_, i) => make(i));

/** Half the mountain's width, d below the summit: steep by the crater, easing out to a long gentle foot. */
const half = (d: number) => {
	const k = d / FUJI_HEIGHT;
	return 36 + 0.44 * d + 0.12 * d * k + 0.5 * d * k ** 4;
};
/** The Hoei crater's bump and dip on the right flank. */
const hoei = (d: number) => 22 * Math.exp(-(((d - 1130) / 48) ** 2)) - 14 * Math.exp(-(((d - 1225) / 42) ** 2));
/** Where a line running down from the crater sits at depth d: u is -1 on the left slope, 1 on the right. */
const across = (u: number, d: number) => u * half(d) + (u > 0.9 ? hoei(d) : 0);
const place = ([u, d]: Point): Point => [across(u, d), d];

const RIM: Point[] = [[-36, 5], [-27, -4], [-15, 1], [-5, -3], [7, 2], [20, -7], [36, 5]];
/** The snow's lower edge, as [u, depth]: one gentle wave across the mountain. */
const SNOW_EDGE: Point[] = list(9, (i) => [-1.05 + i * 0.3 + (rnd() - 0.5) * 0.075, (i % 2 ? 885 : 945) + (rnd() - 0.5) * 10]);
/** The crest that splits the light side from the shaded side, as [u, depth]. */
const CREST: Point[] = list(25, (i) => [(i % 2 ? 0.16 : 0.05) + (rnd() - 0.5) * 0.04, i * 105]);

interface Gully {
	u: number;
	top: number;
	length: number;
	width: number;
}
/** Gullies in tiers down the slope, so every part of the climb has some; lower tiers are wider, so they hold more. */
const gullies = (tiers: number, from: number, step: number, width: number): Gully[] =>
	list(tiers, (tier) => {
		const n = 22 + tier * 8;
		return list(n, (i) => ({
			u: -0.95 + (i * 1.9) / (n - 1) + (rnd() - 0.5) * 0.03,
			top: from + tier * step + rnd() * step,
			length: 170 + rnd() * 260,
			width: width * (0.55 + rnd() * 0.75),
		}));
	}).flat();
const ROCK_GULLIES = gullies(5, 950, 230, 7);

/** How far the cloud sea reaches to each side of the middle. */
const REACH = 2600;

/** The breeze carries every cloud the same way, left to right, each at its own pace (px per second). */
const BREEZE = 10;
/** How far off screen a cloud travels before it comes back in on the other side. */
const CLOUD_MARGIN = 300;
/** The few soft clouds on the way up to the cloud sea, each a row of round puffs, bigger in the middle. */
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
	let s = 11 + i;
	const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
	const speed = BREEZE + r() * 8;
	const puffs = list(8, (j) => ({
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

/** One round puff in a colour: solid in the middle, with only its outer edge feathered so it looks soft but not hazy. */
function puffSprite(color: string) {
	const sprite = document.createElement('canvas');
	sprite.width = sprite.height = 128;
	const c = sprite.getContext('2d');
	if (!c) return sprite;
	const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
	g.addColorStop(0, color);
	g.addColorStop(0.72, color);
	g.addColorStop(0.86, color.replace('rgb', 'rgba').replace(')', ',.55)'));
	g.addColorStop(1, color.replace('rgb', 'rgba').replace(')', ',0)'));
	c.fillStyle = g;
	c.fillRect(0, 0, 128, 128);
	return sprite;
}
/** The cloud sea: two flat layers with low swells along the top, which the summit pokes out of. */
const SEA = [
	{ y: 350, color: '214,226,244' },
	{ y: 640, color: '184,203,232' },
].map((layer) => {
	const swells: { x: number; r: number }[] = [];
	for (let x = -REACH; x < REACH; ) {
		const r = 110 + rnd() * 100;
		swells.push({ x: x + r * 0.7, r });
		x += r * 1.28;
	}
	return { ...layer, swells };
});
/** How flat the swells are, and how far down the lowest layer fades away. */
const SWELL = 0.3;
const SEA_FADE = 420;

/** Continue a path as one flowing curve past the points, ending on the last one. */
function flow(c: CanvasRenderingContext2D, points: Point[]) {
	for (let i = 0; i < points.length - 1; i++) {
		const [a, b] = [points[i], points[i + 1]];
		c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
	}
	const [x, y] = points[points.length - 1];
	c.lineTo(x, y);
}

function outline(c: CanvasRenderingContext2D) {
	c.beginPath();
	for (let d = DEPTH; d > 8; d -= 12) c.lineTo(across(-1, d), d);
	flow(c, RIM);
	for (let d = 8; d <= DEPTH; d += 12) c.lineTo(across(1, d), d);
	c.lineTo(across(1, DEPTH), DEPTH);
	c.closePath();
}

function fillShade(c: CanvasRenderingContext2D, color: string) {
	c.fillStyle = color;
	c.beginPath();
	c.moveTo(across(0.12, 0), -40);
	flow(c, CREST.map(place));
	c.lineTo(4000, CREST[CREST.length - 1][1]);
	c.lineTo(4000, -40);
	c.closePath();
	c.fill();
}

function fillGullies(c: CanvasRenderingContext2D, gullies: Gully[], color: string, from: number, to: number) {
	c.fillStyle = color;
	for (const g of gullies) {
		if (g.top > to || g.top + g.length < from) continue;
		const edge = (k: number, side: number) => {
			const d = g.top + g.length * k;
			c.lineTo(across(g.u + Math.sin(k * 5 + g.top) * 0.008, d) + side * g.width * Math.sin(Math.PI * Math.min(1, k * 0.9 + 0.05)), d);
		};
		c.beginPath();
		for (let i = 0; i <= 10; i++) edge(i / 10, -1);
		for (let i = 10; i >= 0; i--) edge(i / 10, 1);
		c.closePath();
		c.fill();
	}
}


/** Paint the part of the mountain between two depths; the canvas edge crops its sides. */
function paint(c: CanvasRenderingContext2D, from: number, to: number) {
	c.save();
	outline(c);
	c.clip();
	const rock = c.createLinearGradient(0, 750, 0, FUJI_HEIGHT);
	rock.addColorStop(0, '#7593c0');
	rock.addColorStop(0.55, '#5b7bab');
	rock.addColorStop(1, '#48689a');
	c.fillStyle = rock;
	c.fillRect(-4000, -40, 8000, DEPTH + 40);
	fillGullies(c, ROCK_GULLIES, 'rgba(38,62,108,.2)', from, to);
	fillShade(c, 'rgba(30,54,100,.3)');

	c.save();
	const edge = SNOW_EDGE.map(place);
	c.beginPath();
	c.moveTo(-2000, -40);
	c.lineTo(-2000, edge[0][1]);
	c.lineTo(edge[0][0], edge[0][1]);
	flow(c, edge);
	c.lineTo(2000, edge[edge.length - 1][1]);
	c.lineTo(2000, -40);
	c.closePath();
	c.clip();
	const snow = c.createLinearGradient(0, 0, 0, 1150);
	snow.addColorStop(0, '#eef4fc');
	snow.addColorStop(1, '#c6d6ec');
	c.fillStyle = snow;
	c.fillRect(-2000, -40, 4000, 1400);
	fillShade(c, 'rgba(84,116,166,.42)');
	c.restore();

	// the crater's hollow, just inside the rim
	c.fillStyle = 'rgba(84,116,166,.5)';
	c.beginPath();
	c.moveTo(-27, 0);
	flow(c, [[-27, -1], [-12, 5], [4, 5], [20, 1], [30, 2]]);
	c.lineTo(20, 9);
	c.quadraticCurveTo(0, 12, -27, 0);
	c.fill();
	c.restore();

}


/** The mountain is kept as painted strips this tall, so only the part on screen takes up memory. */
const STRIP = 400;

/** Draws Fuji. Strips are painted once as they come into view, as the detail is too much to redraw every frame. */
export class Fuji {
	private strips = new Map<number, HTMLCanvasElement>();
	private key = '';

	/**
	 * Draw the mountain and its cloud sea across a view vw wide and vh tall, with its summit in the middle at height top.
	 * The soft clouds are drawn separately by drawClouds, so the game can put them in front of the tower.
	 */
	draw(c: CanvasRenderingContext2D, vw: number, vh: number, top: number, t: number) {
		const width = Math.min(vw, 2 * half(DEPTH));
		const scale = Math.min(2, c.getTransform().a || 1);
		const key = `${width}x${scale}`;
		if (key !== this.key) this.strips.clear();
		this.key = key;
		const first = Math.max(0, Math.floor((HEADROOM - top) / STRIP));
		const last = Math.min(Math.floor((DEPTH + HEADROOM) / STRIP), Math.floor((vh + HEADROOM - top) / STRIP));
		for (const i of this.strips.keys()) if (i < first || i > last) this.strips.delete(i);
		for (let i = first; i <= last; i++) {
			const strip = this.strips.get(i) ?? this.paintStrip(i, width, scale);
			if (strip) c.drawImage(strip, (vw - width) / 2, top - HEADROOM + i * STRIP, width, STRIP + 1);
		}
		this.drawSea(c, vw, vh, top, t);
	}

	private puffs: { white: HTMLCanvasElement; shadow: HTMLCanvasElement } | null = null;

	/**
	 * The soft clouds, drifting on the breeze from left to right and slowly changing shape. The game draws them over the
	 * tower, so they float in front of it. As in draw, top is the summit's height on screen; clouds only show above cloudBase, a distance below
	 * the summit, so none show on the first screen.
	 */
	drawClouds(c: CanvasRenderingContext2D, vw: number, vh: number, top: number, cloudBase: number, t: number) {
		this.puffs ??= { white: puffSprite('rgb(226,235,248)'), shadow: puffSprite('rgb(184,203,232)') };
		const { white, shadow } = this.puffs;
		const span = vw + 2 * CLOUD_MARGIN;
		for (const { x: cx, depth, w, speed, puffs } of CLOUDS) {
			const x = (((cx + vw / 2 + t * speed + CLOUD_MARGIN) % span) + span) % span - CLOUD_MARGIN;
			const y = top + depth;
			if (depth + 30 > cloudBase || y < -w || y - w > vh) continue;
			const place = (p: (typeof puffs)[number]) => {
				const s = w * p.size * PUFF_SIZE * (1 + 0.1 * Math.sin(t * 0.35 + p.phase));
				return [x + p.dx * w + Math.sin(t * 0.25 + p.phase) * 5 - s, y + p.dy * w * PUFF_FLAT - s * PUFF_FLAT, s * 2, s * 2 * PUFF_FLAT];
			};
			// a light blue underside first, then the white body over it
			for (const p of puffs) {
				const [a, b, pw, ph] = place(p);
				c.drawImage(shadow, a, b + ph * 0.18, pw, ph);
			}
			for (const p of puffs) {
				const [a, b, pw, ph] = place(p);
				c.drawImage(white, a, b, pw, ph);
			}
		}
	}
	/** The cloud sea, upper layer first. The lower one covers its end, then fades out over the mountain. */
	private drawSea(c: CanvasRenderingContext2D, vw: number, vh: number, top: number, t: number) {
		SEA.forEach(({ y: d, color, swells }, i) => {
			const y = top + d;
			const below = SEA[i + 1];
			const depth = below ? below.y - d + 20 : SEA_FADE;
			if (y + depth < 0 || y - 70 > vh) return;
			const fill = c.createLinearGradient(0, y, 0, y + depth);
			fill.addColorStop(0, `rgb(${color})`);
			fill.addColorStop(0.25, `rgba(${color},${below ? 1 : 0.95})`);
			fill.addColorStop(1, `rgba(${color},${below ? 1 : 0})`);
			c.fillStyle = fill;
			c.beginPath();
			c.rect(0, y, vw, depth);
			const drift = vw / 2 + Math.sin(t * 0.06 + d) * 16;
			for (const { x, r } of swells) {
				if (x + drift + r < 0 || x + drift - r > vw) continue;
				c.moveTo(x + drift - r, y + 1);
				c.ellipse(x + drift, y + 1, r, r * SWELL, 0, Math.PI, Math.PI * 2);
				c.closePath();
			}
			c.fill();
		});
	}

	/** Each strip is a pixel taller than its place, so neighbours overlap and no seam shows. */
	private paintStrip(i: number, width: number, scale: number) {
		const strip = document.createElement('canvas');
		strip.width = Math.ceil(width * scale);
		strip.height = Math.ceil((STRIP + 1) * scale);
		const c = strip.getContext('2d');
		if (!c) return null;
		const from = i * STRIP - HEADROOM;
		c.scale(strip.width / width, strip.height / (STRIP + 1));
		c.translate(width / 2, -from);
		paint(c, from, from + STRIP + 1);
		this.strips.set(i, strip);
		return strip;
	}
}
