/**
 * Mount Fuji behind Snowball Stack: one very tall, symmetrical cone with a flat notched crater, a plain snow cap,
 * a small bump on the right flank (the Hoei crater), rolling foothills at its foot and a calm sea of cloud below its summit.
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

/** How far the foothills and the cloud sea reach to each side of the middle. */
const REACH = 2600;
/** Three rolling foothills along the foot of the mountain, farthest first: where each starts, its rolling edge and colours. */
const HILLS: { y: number; roll: (x: number) => number; colors: [top: string, bottom: string] }[] = [
	{ y: 2240, roll: (x) => Math.sin(x / 210 + 1) * 16 + Math.sin(x / 83) * 6, colors: ['#5676a6', '#4a6897'] },
	{ y: 2308, roll: (x) => Math.sin(x / 170 + 3) * 14 + Math.sin(x / 71 + 1) * 5, colors: ['#426190', '#36527f'] },
	{ y: 2384, roll: (x) => Math.sin(x / 190 + 5) * 9 + Math.sin(x / 60) * 3, colors: ['#2c4672', '#22385f'] },
];

/** The few clouds on the way up to the cloud sea, as [x, depth, half width]. */
const CLOUDS = [
	[-470, 1520, 78],
	[330, 1450, 64],
	[-210, 1350, 60],
	[540, 1300, 86],
	[-560, 1230, 70],
	[190, 1190, 74],
	[-330, 1100, 92],
	[430, 1060, 80],
];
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

/** The foothills, farthest first, each hiding the foot of the one behind. */
function paintHills(c: CanvasRenderingContext2D, to: number) {
	for (const { y, roll, colors } of HILLS) {
		if (y - 30 > to) continue;
		const land = c.createLinearGradient(0, y, 0, y + 80);
		land.addColorStop(0, colors[0]);
		land.addColorStop(1, colors[1]);
		c.fillStyle = land;
		c.beginPath();
		c.moveTo(-REACH, DEPTH + 10);
		for (let x = -REACH; x <= REACH; x += 10) c.lineTo(x, y + roll(x));
		c.lineTo(REACH, DEPTH + 10);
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

	paintHills(c, to);
}

function pill(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
	const r = h / 2;
	c.moveTo(x + r, y);
	c.arcTo(x + w, y, x + w, y + h, r);
	c.arcTo(x + w, y + h, x, y + h, r);
	c.arcTo(x, y + h, x, y, r);
	c.arcTo(x, y, x + w, y, r);
	c.closePath();
}

/** The mountain is kept as painted strips this tall, so only the part on screen takes up memory. */
const STRIP = 400;

/** Draws Fuji. Strips are painted once as they come into view, as the detail is too much to redraw every frame. */
export class Fuji {
	private strips = new Map<number, HTMLCanvasElement>();
	private key = '';

	/**
	 * Draw it across a view vw wide and vh tall, with its summit in the middle at height top. Single clouds only float
	 * above cloudBase, a distance below the summit, so none show on the first screen.
	 */
	draw(c: CanvasRenderingContext2D, vw: number, vh: number, top: number, cloudBase: number, t: number) {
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
		this.drawClouds(c, vw, vh, top, cloudBase, t);
		this.drawSea(c, vw, vh, top, t);
	}

	/** The few single clouds, drifting a little: a flat base with two round bumps. */
	private drawClouds(c: CanvasRenderingContext2D, vw: number, vh: number, top: number, cloudBase: number, t: number) {
		c.fillStyle = 'rgba(222,233,248,.85)';
		CLOUDS.forEach(([cx, d, w], i) => {
			const x = vw / 2 + cx + Math.sin(t * 0.1 + i) * 14;
			const y = top + d;
			if (d + 30 > cloudBase || x + w < 0 || x - w > vw || y < 0 || y - w > vh) return;
			c.beginPath();
			pill(c, x - w, y - w * 0.3, w * 2, w * 0.3);
			for (const [dx, r] of [[-0.22, 0.34], [0.28, 0.42]]) {
				c.moveTo(x + (dx - r) * w, y - w * 0.15);
				c.arc(x + dx * w, y - w * 0.15, r * w, Math.PI, Math.PI * 2);
				c.closePath();
			}
			c.fill();
		});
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
