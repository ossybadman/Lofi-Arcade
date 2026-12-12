/**
 * Mount Fuji behind Snowball Stack: one very tall, symmetrical cone with a flat notched crater, long fingers of
 * snow running down its gullies, a small bump on the right flank (the Hoei crater) and pine forest at its foot.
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
/** The snow's lower edge, as [u, depth]: it reaches lowest down the gullies, in long and short fingers. */
const SNOW_EDGE: Point[] = list(53, (i) => {
	const u = -1.04 + i * 0.04 + (rnd() - 0.5) * 0.015;
	return [u, i % 2 ? 800 + rnd() * 90 : (i % 4 ? 960 : 1080) + rnd() * 90];
});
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
const SNOW_GULLIES = gullies(4, 20, 230, 4.2);
const ROCK_GULLIES = gullies(5, 950, 230, 7);

/** Forest colours by row, from the thin tree line down to the foot. */
const PINES = ['#4a6a9b', '#44649a', '#3f5e92', '#3a588a', '#355282', '#314c7a', '#2d4773', '#29426c', '#263d65', '#243a61', '#22375d', '#20345a'];
const TREE_ROWS = 15;
const TREE_LINE = 2060;
const TREES = list(TREE_ROWS, (row) => {
	const color = PINES[Math.round((row / (TREE_ROWS - 1)) * (PINES.length - 1))];
	const trees: { x: number; y: number; s: number; color: string }[] = [];
	const keep = [0.2, 0.4, 0.6, 0.85][row] ?? 1;
	for (let x = -1500 + (row % 2) * 16; x < 1500; x += 32) {
		if (rnd() >= keep) continue;
		const tree = { x: x + (rnd() - 0.5) * 12, y: TREE_LINE + row * 30 + (rnd() - 0.5) * 12, s: 0.85 + row * 0.055 + rnd() * 0.3, color };
		if (Math.abs(tree.x) < half(tree.y) - 6) trees.push(tree);
	}
	return trees;
}).flat();

/** Cloud belts crossing the mountain, so the climb passes through one every so often. */
const CLOUDS = [
	[560, 70, 0.34],
	[1010, 95, 0.38],
	[1420, 125, 0.44],
].flatMap(([y, w, alpha], belt) =>
	list(7, (i) => ({ x: (i - 3) * w * 2.3 + (belt % 2 ? w : 0) + (rnd() - 0.5) * w, y: y + (rnd() - 0.5) * 60, w: w * (0.8 + rnd() * 0.4), alpha })),
);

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

function drawPine(c: CanvasRenderingContext2D, { x, y, s, color }: (typeof TREES)[number]) {
	c.fillStyle = color;
	c.beginPath();
	c.moveTo(x, y - 30 * s);
	c.quadraticCurveTo(x + 4 * s, y - 18 * s, x + 11 * s, y + 6 * s);
	c.lineTo(x - 11 * s, y + 6 * s);
	c.quadraticCurveTo(x - 4 * s, y - 18 * s, x, y - 30 * s);
	c.fill();
	// a dusting of snow on the tip
	c.fillStyle = 'rgba(200,217,240,.22)';
	c.beginPath();
	c.moveTo(x, y - 30 * s);
	c.quadraticCurveTo(x + 2.6 * s, y - 22 * s, x + 5 * s, y - 15 * s);
	c.lineTo(x + s, y - 18 * s);
	c.lineTo(x - 3 * s, y - 13 * s);
	c.quadraticCurveTo(x - 2 * s, y - 22 * s, x, y - 30 * s);
	c.fill();
}

/** Paint the part of the mountain between two depths; the canvas edge crops the rest. */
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
	fillGullies(c, SNOW_GULLIES, 'rgba(120,150,196,.22)', from, to);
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

	for (const tree of TREES) if (tree.y > from - 20 && tree.y < to + 60) drawPine(c, tree);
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
	 * Draw it across a view vw wide and vh tall, with its summit in the middle at height top. Clouds only float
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
		// thin cloud bands, drifting a little
		CLOUDS.forEach((cloud, i) => {
			const x = vw / 2 + cloud.x + Math.sin(t * 0.15 + i) * 14;
			const y = top + cloud.y;
			const { w } = cloud;
			const h = w * 0.11;
			if (cloud.y + h * 2 > cloudBase || x + w < 0 || x - w > vw || y + h * 2 < 0 || y - h * 2 > vh) return;
			c.fillStyle = `rgba(190,208,234,${cloud.alpha})`;
			c.beginPath();
			pill(c, x - w, y - h * 0.5, w * 2, h);
			pill(c, x - w * 0.62, y - h * 1.35, w, h * 1.1);
			pill(c, x - w * 0.1, y + h * 0.25, w * 0.95, h * 0.9);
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
