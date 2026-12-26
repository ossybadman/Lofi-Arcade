/**
 * Mount Fuji behind Snowball Stack: one very tall, symmetrical cone with a flat notched crater, a snow cap,
 * a small bump on the right flank (the Hoei crater) and a calm sea of cloud below its summit.
 * The moon lights its right side: a ridge runs down the middle, and long plain planes run from the crater to the foot.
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
/** The snow's lower edge, as [u, depth]: one soft wave across the mountain, no two swells alike. */
const SNOW_EDGE: Point[] = [[-1.1, 926], [-0.84, 900], [-0.62, 966], [-0.42, 898], [-0.25, 950], [-0.07, 902], [0.12, 962], [0.34, 890], [0.55, 970], [0.76, 902], [0.94, 948], [1.1, 915]];
/** The ridge between the side in shade and the side in moonlight, as [x, depth]: small bends, so it runs quietly up behind the tower. */
const RIDGE: Point[] = [[0, -40], [5, 120], [-22, 310], [6, 540], [-38, 780], [2, 1030], [-56, 1300], [-8, 1570], [-78, 1850], [-18, 2120], [-92, 2350], [-60, DEPTH + 60]];

/** A long plane of the slope, as the [u, depth] points down its left and right edges. */
type Plane = [left: Point[], right: Point[]];
/** Planes turned a little away from the moon, on the lit side. */
const DIMMER: Plane[] = [
	[
		[[0.4, -40], [0.47, 330], [0.4, 700], [0.45, 1090], [0.38, 1490], [0.42, 1900], [0.37, 2260], [0.4, DEPTH + 60]],
		[[1.3, -40], [1.3, 440], [0.8, 760], [0.72, 1130], [0.61, 1530], [0.62, 1940], [0.56, 2280], [0.58, DEPTH + 60]],
	],
	[[[0.1, 1030], [0.125, 1440], [0.105, 1800], [0.135, 2160], [0.12, DEPTH + 60]], [[0.1, 1030], [0.2, 1490], [0.19, 1870], [0.245, 2220], [0.24, DEPTH + 60]]],
	[[[0.8, 900], [0.76, 1300], [0.79, 1760], [0.74, 2200], [0.75, DEPTH + 60]], [[0.8, 900], [0.86, 1350], [0.85, 1800], [0.89, 2200], [0.87, DEPTH + 60]]],
];
/** Planes that catch a little moonlight, on the side in shade. */
const BRIGHTER: Plane[] = [
	[
		[[-1.3, -40], [-1.3, 400], [-0.8, 700], [-0.69, 1090], [-0.61, 1480], [-0.6, 1920], [-0.54, 2260], [-0.56, DEPTH + 60]],
		[[-0.42, -40], [-0.5, 350], [-0.42, 720], [-0.46, 1130], [-0.38, 1530], [-0.41, 1950], [-0.36, 2290], [-0.38, DEPTH + 60]],
	],
	[[[-0.13, 1300], [-0.215, 1700], [-0.2, 2060], [-0.25, 2320], [-0.24, DEPTH + 60]], [[-0.13, 1300], [-0.12, 1740], [-0.14, 2110], [-0.115, 2400], [-0.12, DEPTH + 60]]],
	[[[-0.8, 960], [-0.87, 1400], [-0.85, 1860], [-0.89, DEPTH + 60]], [[-0.8, 960], [-0.75, 1380], [-0.77, 1820], [-0.72, DEPTH + 60]]],
];

/** The colors of the rock and of the snow, top to bottom, with the tones laid over them. */
const ROCK = { from: 850, to: FUJI_HEIGHT, stops: ['#7fa8e2', '#5a88cd', '#4373b8', '#33629f'], shade: 'rgba(16,38,98,.36)', dimmer: 'rgba(16,38,98,.12)', brighter: 'rgba(160,196,250,.1)' };
const SNOW = { from: 0, to: 960, stops: ['#f3f7fe', '#d6e3f6'], shade: 'rgba(62,104,178,.4)', dimmer: 'rgba(62,104,178,.13)', brighter: 'rgba(255,255,255,.16)' };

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
/** How far below the summit the cloud sea starts. */
export const CLOUD_SEA = 350;
/** The cloud sea: two flat layers with low swells along the top, which the summit pokes out of. */
const SEA = [
	{ y: CLOUD_SEA, color: '214,226,244' },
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
/** How flat the swells are, how far each layer reaches under the next, and how far down the lowest one thins out. */
const SWELL = 0.3;
const SEA_LAP = 20;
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

/** Continue a path down a bent line, with its corners softly rounded. */
function bend(c: CanvasRenderingContext2D, points: Point[], radius: number) {
	c.lineTo(...points[0]);
	for (let i = 1; i < points.length - 1; i++) c.arcTo(...points[i], ...points[i + 1], radius);
	c.lineTo(...points[points.length - 1]);
}

/** Fill the rock or the snow, then lay its side in shade and its planes over it. */
function fillSlope(c: CanvasRenderingContext2D, { from, to, stops, shade, dimmer, brighter }: typeof ROCK) {
	const color = c.createLinearGradient(0, from, 0, to);
	stops.forEach((stop, i) => color.addColorStop(i / (stops.length - 1), stop));
	c.fillStyle = color;
	c.fillRect(-4000, -40, 8000, DEPTH + 40);

	c.fillStyle = shade;
	c.beginPath();
	bend(c, RIDGE, 40);
	c.lineTo(-4000, DEPTH + 60);
	c.lineTo(-4000, -40);
	c.closePath();
	c.fill();
	for (const [planes, tone] of [[DIMMER, dimmer], [BRIGHTER, brighter]] as const) {
		c.fillStyle = tone;
		for (const [left, right] of planes) {
			c.beginPath();
			bend(c, left.map(place), 30);
			bend(c, right.map(place).reverse(), 30);
			c.closePath();
			c.fill();
		}
	}
}

/** Paint the whole mountain; the canvas edge crops it to the part on show. */
function paint(c: CanvasRenderingContext2D) {
	c.save();
	outline(c);
	c.clip();
	fillSlope(c, ROCK);
	// a light mist at the foot sets the mountain back from the snow in front of it
	const mist = c.createLinearGradient(0, 2060, 0, FUJI_HEIGHT);
	mist.addColorStop(0, 'rgba(130,180,242,0)');
	mist.addColorStop(1, 'rgba(130,180,242,.24)');
	c.fillStyle = mist;
	c.fillRect(-4000, 2060, 8000, DEPTH);

	c.save();
	const edge = SNOW_EDGE.map(place);
	c.beginPath();
	c.moveTo(-2000, -40);
	c.lineTo(-2000, edge[0][1]);
	c.lineTo(...edge[0]);
	flow(c, edge);
	c.lineTo(2000, edge[edge.length - 1][1]);
	c.lineTo(2000, -40);
	c.closePath();
	c.clip();
	fillSlope(c, SNOW);
	c.restore();

	// the crater's hollow, just inside the rim
	c.fillStyle = 'rgba(70,108,176,.45)';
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
/** Each strip runs on a little under the next one, so no seam shows. */
const LAP = 2;

/** Draws Fuji. Strips are painted once as they come into view, which leaves each frame with very little to draw. */
export class Fuji {
	private strips = new Map<number, HTMLCanvasElement>();
	private key = '';

	/**
	 * Draw the mountain and its cloud sea across a view vw wide and vh tall, with its summit in the middle at height top.
	 * The soft clouds are drawn separately by drawClouds, so the game can put them in front of the tower.
	 */
	draw(c: CanvasRenderingContext2D, vw: number, vh: number, top: number, t: number) {
		const width = Math.min(vw, 2 * half(DEPTH));
		const scale = Math.min(3, c.getTransform().a || 1);
		const key = `${width}x${scale}`;
		if (key !== this.key) this.strips.clear();
		this.key = key;
		const first = Math.max(0, Math.floor((HEADROOM - top) / STRIP));
		const last = Math.min(Math.floor((DEPTH + HEADROOM) / STRIP), Math.floor((vh + HEADROOM - top) / STRIP));
		for (const i of this.strips.keys()) if (i < first || i > last) this.strips.delete(i);
		for (let i = first; i <= last; i++) {
			const strip = this.strips.get(i) ?? this.paintStrip(i, width, scale);
			if (strip) c.drawImage(strip, (vw - width) / 2, top - HEADROOM + i * STRIP, width, STRIP + LAP);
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
	/** The cloud sea, upper layer first. The lower one covers its end, then thins out into mist. */
	private drawSea(c: CanvasRenderingContext2D, vw: number, vh: number, top: number, t: number) {
		SEA.forEach(({ y: d, color, swells }, i) => {
			const y = top + d;
			const below = SEA[i + 1];
			const depth = below ? below.y - d + SEA_LAP : SEA_FADE;
			if (y + depth < 0 || y - 70 > vh) return;
			const mist = c.createLinearGradient(0, y + SEA_LAP, 0, y + depth);
			for (let k = 0; k <= 1; k += 0.125) mist.addColorStop(k, `rgba(${color},${1 - k * k * (3 - 2 * k)})`);
			c.fillStyle = below ? `rgb(${color})` : mist;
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

	private paintStrip(i: number, width: number, scale: number) {
		const strip = document.createElement('canvas');
		strip.width = Math.ceil(width * scale);
		strip.height = Math.ceil((STRIP + LAP) * scale);
		const c = strip.getContext('2d');
		if (!c) return null;
		const from = i * STRIP - HEADROOM;
		c.scale(strip.width / width, strip.height / (STRIP + LAP));
		c.translate(width / 2, -from);
		paint(c);
		this.strips.set(i, strip);
		return strip;
	}
}
