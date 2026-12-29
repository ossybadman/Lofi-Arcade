/**
 * Slope art in the style of the Lofi the Yeti illustrations: dark ink lines, flat fills with one darker shade, and heavy
 * snow on everything that stands still.
 */
import { COLORS, ell } from './draw';

export const INK = COLORS.outline;
/** Snow on top of things, and the blue it has in the shade. */
const SNOW = '#ffffff';
const SNOW_SHADE = '#c9dff0';

export type XY = readonly [x: number, y: number];

export function outline(c: CanvasRenderingContext2D, w = 1.6) {
	c.lineWidth = w;
	c.strokeStyle = INK;
	c.lineJoin = 'round';
	c.lineCap = 'round';
	c.stroke();
}
/** A closed shape with straight sides. */
export function poly(c: CanvasRenderingContext2D, points: readonly XY[]) {
	c.beginPath();
	for (const [x, y] of points) c.lineTo(x, y);
	c.closePath();
}
/** A closed soft shape: the points are its corners, rounded off. */
export function soft(c: CanvasRenderingContext2D, points: readonly XY[]) {
	const mid = ([a, b]: XY, [p, q]: XY): XY => [(a + p) / 2, (b + q) / 2];
	c.beginPath();
	c.moveTo(...mid(points[points.length - 1], points[0]));
	points.forEach((p, i) => c.quadraticCurveTo(...p, ...mid(p, points[(i + 1) % points.length])));
	c.closePath();
}
/** Paint inside a shape only. `shape` draws its line. */
export function inside(c: CanvasRenderingContext2D, shape: () => void, paint: () => void) {
	c.save();
	shape();
	c.clip();
	paint();
	c.restore();
}
export function fill(c: CanvasRenderingContext2D, color: string) {
	c.fillStyle = color;
	c.fill();
}
/** The shade something throws on the slope, to its right. */
function shade(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
	c.fillStyle = 'rgba(60,110,160,.22)';
	ell(c, x, y, rx, ry);
}

// ---------- pines ----------

/** One layer of branches: its top, and its ragged edge from left to right, a tip and a notch in turn. */
export interface Layer {
	top: XY;
	edge: readonly XY[];
	/** the edge of the snow that lies on it, from left to right */
	snow: readonly XY[];
}
const PINE: readonly Layer[] = [
	{
		top: [0, -31],
		edge: [[-20, -7.5], [-14.6, -9.4], [-12.6, -4.2], [-7.2, -7.6], [-4.4, -2.6], [0.6, -6.8], [4.8, -2.4], [9, -7.2], [12.8, -3.9], [15.2, -9.2], [20, -7]],
		snow: [[-16.4, -11.6], [-13.4, -8.8], [-10, -13.4], [-6.4, -10], [-2.6, -15.4], [1.4, -12.6], [5, -16.6], [8.8, -13.6], [11.6, -16.4]],
	},
	{
		top: [0.4, -44],
		edge: [[-15.6, -21], [-10.8, -22.6], [-8.8, -17.4], [-3.8, -20.8], [-0.4, -16.2], [4, -20.4], [8.6, -17.2], [11.2, -22.4], [15.8, -20.4]],
		snow: [[-12.6, -25], [-9.6, -22.2], [-6.2, -27], [-2.4, -23.6], [1.8, -29], [5.2, -26.2], [8.6, -29.4]],
	},
	{
		top: [0.6, -56],
		edge: [[-10.6, -33.6], [-6.6, -35.2], [-4.4, -30.6], [0.2, -34], [3.8, -30.2], [6.8, -34.8], [11.2, -33]],
		snow: [[-8, -38.4], [-5.2, -35.6], [-2, -40.4], [1.6, -37.2], [5.4, -42]],
	},
];

export function layerPath(c: CanvasRenderingContext2D, { top, edge }: Layer) {
	const [first] = edge;
	c.beginPath();
	c.moveTo(...top);
	// its sides sag a little under the snow
	c.quadraticCurveTo(first[0] * 0.42, first[1] - (first[1] - top[1]) * 0.36, ...first);
	for (let i = 1; i < edge.length; i += 2) {
		const [notch, tip] = [edge[i], edge[i + 1]];
		c.lineTo(...notch);
		c.lineTo(...tip);
	}
	const last = edge[edge.length - 1];
	c.quadraticCurveTo(last[0] * 0.42, last[1] - (last[1] - top[1]) * 0.36, ...top);
	c.closePath();
}
/** The snow on a layer: it covers the top and hangs down in soft lobes. */
export function lyingPath(c: CanvasRenderingContext2D, { top, snow }: Layer) {
	c.beginPath();
	c.moveTo(...top);
	c.quadraticCurveTo(snow[0][0] * 0.42, snow[0][1] - (snow[0][1] - top[1]) * 0.36, ...snow[0]);
	for (let i = 1; i < snow.length - 1; i += 2) {
		// a lobe hangs from here to the next notch
		const [low, notch] = [snow[i], snow[i + 1]];
		c.quadraticCurveTo(low[0] - 1.8, low[1] + 1.6, low[0] + 0.6, low[1] + 0.2);
		c.quadraticCurveTo(low[0] + 2, low[1] - 1.2, ...notch);
	}
	const last = snow[snow.length - 1];
	c.quadraticCurveTo(last[0] * 0.5, last[1] - (last[1] - top[1]) * 0.36, ...top);
	c.closePath();
}
function trunk(c: CanvasRenderingContext2D, color: string) {
	poly(c, [[-3.4, -9], [3.4, -9], [4.2, 1], [-4.2, 1]]);
	fill(c, color);
	outline(c, 1.4);
}
/** Its foot stands in snow. */
function foot(c: CanvasRenderingContext2D) {
	c.beginPath();
	c.moveTo(-8.6, 2.4);
	c.quadraticCurveTo(-5.6, -1.8, -2.4, -0.4);
	c.quadraticCurveTo(0.6, -2.6, 3.6, -0.4);
	c.quadraticCurveTo(7.4, -1.4, 9.4, 2.4);
	c.closePath();
	fill(c, SNOW);
}

/** Pine tree under heavy snow, with its foot at (x, y). About 40 wide and 56 tall at s = 1. */
export function drawLofiTree(c: CanvasRenderingContext2D, x: number, y: number, s: number, hit = false) {
	c.save();
	c.translate(x, y);
	c.scale(s, s);
	shade(c, 7, 1, 19, 5);
	trunk(c, '#7a5236');
	foot(c);
	const [green, dark] = hit ? ['#77a35f', '#5e8a4b'] : ['#568540', '#3b6630'];
	for (const layer of PINE) {
		const path = () => layerPath(c, layer);
		const [low, high] = [layer.edge[0][1], layer.top[1]];
		path();
		fill(c, green);
		inside(c, path, () => {
			// the side away from the light, and the needles under the snow
			c.fillStyle = dark;
			c.beginPath();
			c.moveTo(1, high);
			c.quadraticCurveTo(0, (low + high) / 2, 4.6, low + 6);
			c.lineTo(24, low + 6);
			c.lineTo(24, high);
			c.fill();
			c.strokeStyle = dark;
			c.lineWidth = 1.1;
			c.lineCap = 'round';
			for (const [nx, ny] of layer.edge.filter((_, i) => i % 2)) {
				c.beginPath();
				c.moveTo(nx, ny - 0.4);
				c.lineTo(nx * 0.8, ny - 4);
				c.stroke();
			}
		});
		path();
		outline(c);
		// when he runs into it, its snow comes down
		if (hit) continue;
		const cap = () => lyingPath(c, layer);
		cap();
		fill(c, SNOW);
		inside(c, cap, () => {
			c.fillStyle = SNOW_SHADE;
			c.beginPath();
			c.moveTo(0.6, high);
			c.quadraticCurveTo(0.4, (low + high) / 2, 5, low);
			c.lineTo(24, low);
			c.lineTo(24, high);
			c.fill();
		});
		cap();
		outline(c, 1.3);
	}
	c.restore();
}

/** Its layers hang down like fingers, as the frosted trees in the Lofi art do. */
const FROSTED: readonly Layer[] = [
	{ top: [0, -30], edge: [[-18.6, -4.4], [-13, -8.6], [-9.6, -2.6], [-5, -7.8], [-0.6, -2], [4.4, -7.8], [9.4, -2.8], [12.8, -8.6], [18.6, -4]], snow: [] },
	{ top: [0, -39.4], edge: [[-15.2, -15.4], [-10.2, -18.8], [-7, -13], [-2.8, -18], [1, -12.4], [5, -18], [9, -13.8], [11.4, -18.6], [15.6, -15]], snow: [] },
	{ top: [0.2, -48], edge: [[-11.4, -26], [-7.2, -28.8], [-4, -23.6], [0.4, -28], [4.6, -23.6], [7.4, -28.6], [12, -25.6]], snow: [] },
	{ top: [0.4, -57], edge: [[-7.6, -36.6], [-4, -38.8], [-0.4, -34.2], [3.2, -38.4], [8.2, -36]], snow: [] },
];

/** A pine white with frost from top to foot, the same size. */
export function drawWhiteTree(c: CanvasRenderingContext2D, x: number, y: number, s: number, hit = false) {
	c.save();
	c.translate(x, y);
	c.scale(s, s);
	shade(c, 7, 1, 19, 5);
	trunk(c, '#6b4a35');
	foot(c);
	const [body, dark] = hit ? ['#eef6fc', '#c9def0'] : ['#ffffff', '#b9d0e8'];
	for (const layer of FROSTED) {
		const path = () => layerPath(c, layer);
		const [low, high] = [layer.edge[0][1], layer.top[1]];
		path();
		fill(c, body);
		inside(c, path, () => {
			// its shade: the right side, and in between the fingers
			c.fillStyle = dark;
			c.beginPath();
			c.moveTo(1.4, high);
			c.quadraticCurveTo(2.4, (low + high) / 2, 7.4, low + 6);
			c.lineTo(24, low + 6);
			c.lineTo(24, high);
			c.fill();
			for (const [nx, ny] of layer.edge.filter((_, i) => i % 2)) {
				poly(c, [[nx - 1.9, ny + 2.6], [nx * 0.82, ny - 5.4], [nx + 1.9, ny + 2.6]]);
				c.fill();
			}
		});
		path();
		outline(c);
	}
	c.restore();
}

// ---------- a snowman ----------

const TWIGS = [
	[[-8, -28], [-16.6, -34.4], [-19.4, -32.6], [-16.6, -34.4], [-17.8, -38]],
	[[8, -28.6], [16.4, -32.4], [19.4, -30.2], [16.4, -32.4], [18.4, -36]],
] as const;

/** A snowman, as tall and wide as a pine is. */
export function drawSnowman(c: CanvasRenderingContext2D, x: number, y: number, s: number, way = 1) {
	c.save();
	c.translate(x, y);
	c.scale(s * way, s);
	shade(c, 6 * way, 1, 17, 5);
	// arms of twigs
	for (const [width, color] of [[3.4, INK], [1.5, '#8a5f3e']] as const) {
		c.strokeStyle = color;
		c.lineWidth = width;
		c.lineCap = c.lineJoin = 'round';
		for (const twig of TWIGS) {
			c.beginPath();
			for (const [tx, ty] of twig) c.lineTo(tx, ty);
			c.stroke();
		}
	}
	for (const [by, r] of [[-11, 12.6], [-28, 9.4], [-42, 7.4]]) {
		const ball = () => {
			c.beginPath();
			c.ellipse(0, by, r * 1.04, r, 0, 0, Math.PI * 2);
		};
		ball();
		fill(c, SNOW);
		inside(c, ball, () => {
			c.fillStyle = SNOW_SHADE;
			c.beginPath();
			c.arc(0, by, r * 2, 0, Math.PI * 2);
			c.arc(-r * 0.36 * way, by - r * 0.3, r * 1.02, 0, Math.PI * 2, true);
			c.fill();
		});
		ball();
		outline(c);
	}
	// coal, a carrot, and a scarf in the blue of Sui
	c.fillStyle = INK;
	for (const [ex, ey, r] of [[-2.6, -43.8, 1.15], [2.8, -43.8, 1.15], [0.3, -30.4, 1.05], [0.5, -26, 1.05], [0.3, -15.4, 1.1]]) ell(c, ex, ey, r, r);
	poly(c, [[-0.6, -42.6], [9, -40.2], [-0.2, -39.8]]);
	fill(c, '#f28a2e');
	outline(c, 1.1);
	soft(c, [[-7.4, -37.4], [7.4, -37.4], [8.4, -34], [0, -32], [-8.4, -34]]);
	fill(c, '#4da2ff');
	outline(c, 1.2);
	soft(c, [[-6.6, -34.6], [-2.4, -33.8], [-3, -25], [-7.4, -25.6]]);
	fill(c, '#3b86dd');
	outline(c, 1.2);
	c.restore();
}

// ---------- low things: a boulder, blue ice, a log ----------

/** Snow blown against the foot of something. */
function drifted(c: CanvasRenderingContext2D, left: number, right: number, y: number) {
	const w = right - left;
	c.beginPath();
	c.moveTo(left, y + 3);
	c.quadraticCurveTo(left + w * 0.1, y - 2.6, left + w * 0.26, y - 0.4);
	c.quadraticCurveTo(left + w * 0.42, y - 3, left + w * 0.6, y);
	c.quadraticCurveTo(left + w * 0.82, y - 3.2, right, y + 3);
	c.closePath();
	fill(c, SNOW);
}

const BOULDER: readonly XY[] = [[-16, 2], [-16.6, -5.6], [-11.6, -13.6], [-3, -17], [6.6, -16], [14, -9.6], [16.4, -1.6], [13, 3.2], [-10, 3.6]];
function drawBoulder(c: CanvasRenderingContext2D) {
	const path = () => poly(c, BOULDER);
	path();
	fill(c, '#9aa7ba');
	inside(c, path, () => {
		poly(c, [[-18, 6], [-17, -6], [-8.4, -5.4], [-5, 5]]);
		fill(c, '#b6c1d0');
		poly(c, [[6, -18], [18, -10], [18, 6], [4.4, 6], [3, -5.6]]);
		fill(c, '#74829a');
		c.strokeStyle = '#5a6880';
		c.lineWidth = 1;
		c.beginPath();
		for (const line of [[[-8.4, -5.4], [-5.6, 0.6], [-6.6, 4]], [[3, -5.6], [6.4, -2], [5, 3]]] as const) line.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
		c.stroke();
	});
	path();
	outline(c);
	// its cap of snow
	c.beginPath();
	c.moveTo(-14.6, -9.4);
	c.quadraticCurveTo(-11.6, -18.4, -2.6, -20);
	c.quadraticCurveTo(8.4, -21, 14.6, -9.6);
	c.quadraticCurveTo(11.4, -7.4, 9.4, -10.8);
	c.quadraticCurveTo(6.2, -5.4, 2.6, -10);
	c.quadraticCurveTo(-0.6, -12.4, -3.6, -8.8);
	c.quadraticCurveTo(-7, -4.4, -9.6, -9.6);
	c.quadraticCurveTo(-12.6, -11.4, -14.6, -9.4);
	c.closePath();
	fill(c, SNOW);
	outline(c, 1.4);
	c.fillStyle = SNOW_SHADE;
	soft(c, [[3, -17.4], [9.4, -15], [12.2, -10.2], [9.4, -12.4], [5.6, -10]]);
	c.fill();
	drifted(c, -19, 17, 2.6);
}

/** Pieces of blue ice, each with its light side. The ones at the back come first. */
const ICE: readonly { all: readonly XY[]; light: readonly XY[] }[] = [
	{ all: [[-14.6, 2], [-16, -7.4], [-9.4, -14], [-3, -9], [-3, 3]], light: [[-14.6, 2], [-16, -7.4], [-9.4, -14], [-9, -5], [-8.4, 3]] },
	{ all: [[4, 3], [5.4, -9], [11.4, -12.6], [16.4, -5.4], [15.4, 2.6]], light: [[4, 3], [5.4, -9], [11.4, -12.6], [11, -4], [9.6, 3]] },
	{ all: [[-8.4, 3.4], [-6.4, -13], [1.2, -20.6], [8, -12.4], [9.6, 3.4]], light: [[-8.4, 3.4], [-6.4, -13], [1.2, -20.6], [1.8, -9], [0.6, 3.4]] },
];
function drawBlueIce(c: CanvasRenderingContext2D) {
	for (const { all, light } of ICE) {
		poly(c, all);
		fill(c, '#5aa9cf');
		poly(c, light);
		fill(c, '#a9ddf0');
		// where the light catches its edge
		const [, [ax, ay], [bx, by], [mx, my]] = light;
		c.strokeStyle = '#ffffff';
		c.lineWidth = 1.4;
		c.lineCap = 'round';
		c.beginPath();
		c.moveTo(ax + (bx - ax) * 0.28 + 1.6, ay + (by - ay) * 0.28 + 1.6);
		c.lineTo(ax + (bx - ax) * 0.8 + 1.2, ay + (by - ay) * 0.8 + 2.2);
		c.stroke();
		c.strokeStyle = '#3f8bb3';
		c.lineWidth = 1;
		c.beginPath();
		c.moveTo(bx, by);
		c.lineTo(mx, my);
		c.lineTo(...light[4]);
		c.stroke();
		poly(c, all);
		outline(c);
	}
	drifted(c, -18.4, 18.4, 2.6);
}

function drawLog(c: CanvasRenderingContext2D) {
	const path = () => {
		c.beginPath();
		c.moveTo(-10, -13);
		c.lineTo(13.4, -9.4);
		c.quadraticCurveTo(17.6, -4, 14, 3.4);
		c.lineTo(-10, 3.6);
		c.closePath();
	};
	// the stump of a branch
	poly(c, [[5, -10], [7.6, -17.4], [12, -16.2], [10.6, -8.6]]);
	fill(c, '#8a5f3e');
	outline(c, 1.4);
	path();
	fill(c, '#8a5f3e');
	inside(c, path, () => {
		c.fillStyle = '#6b472d';
		c.fillRect(-12, -2.4, 32, 8);
		c.strokeStyle = '#55361f';
		c.lineWidth = 1;
		c.beginPath();
		c.moveTo(-2, -4.4);
		c.lineTo(5, -3.6);
		c.moveTo(3, 0.6);
		c.lineTo(11.4, 0.8);
		c.stroke();
	});
	path();
	outline(c);
	// its end, with rings
	c.beginPath();
	c.ellipse(-10, -4.7, 6.2, 8.4, 0, 0, Math.PI * 2);
	fill(c, '#e0b988');
	outline(c, 1.5);
	c.strokeStyle = '#b98a58';
	c.lineWidth = 1.1;
	for (const k of [0.62, 0.28]) {
		c.beginPath();
		c.ellipse(-10, -4.7, 6.2 * k, 8.4 * k, 0, 0, Math.PI * 2);
		c.stroke();
	}
	// snow along its back
	c.beginPath();
	c.moveTo(-12.4, -12.4);
	c.quadraticCurveTo(-8.6, -17.4, -2, -15.2);
	c.quadraticCurveTo(6, -15.4, 14.6, -9);
	c.quadraticCurveTo(12.8, -5.4, 10, -8.4);
	c.quadraticCurveTo(6.6, -4.8, 3.6, -8.6);
	c.quadraticCurveTo(0.6, -10.4, -1.6, -7.8);
	c.quadraticCurveTo(-4.6, -5.4, -5.4, -10.4);
	c.quadraticCurveTo(-8.8, -13.6, -12.4, -12.4);
	c.closePath();
	fill(c, SNOW);
	outline(c, 1.3);
	drifted(c, -18, 18, 3);
}

/** Something low that lies in the way, with its foot at (x, y): about 34 wide and 20 tall at s = 1. `look` from 0 to 1 picks which. */
export function drawLow(c: CanvasRenderingContext2D, x: number, y: number, s: number, look: number) {
	c.save();
	c.translate(x, y);
	c.scale(s, s);
	shade(c, 4, 2.6, 18, 5);
	(look < 0.4 ? drawBoulder : look < 0.75 ? drawBlueIce : drawLog)(c);
	c.restore();
}

/** A soft snow drift for the slope background, like the shaded mounds in the art. */
export function drawDrift(c: CanvasRenderingContext2D, x: number, y: number, w: number) {
	// blue shadow side of the mound
	c.fillStyle = '#bcd5ef';
	c.beginPath();
	c.moveTo(x - w, y);
	c.quadraticCurveTo(x - w * 0.4, y - w * 0.36, x + w * 0.1, y - w * 0.2);
	c.quadraticCurveTo(x + w * 0.6, y - w * 0.13, x + w, y);
	c.closePath();
	c.fill();
	// thin ink line along the top, like the drawn snow edges in the art
	c.strokeStyle = 'rgba(17,26,43,.35)';
	c.lineWidth = 1;
	c.beginPath();
	c.moveTo(x - w, y);
	c.quadraticCurveTo(x - w * 0.4, y - w * 0.36, x + w * 0.1, y - w * 0.2);
	c.quadraticCurveTo(x + w * 0.6, y - w * 0.13, x + w, y);
	c.stroke();
	c.fillStyle = 'rgba(255,255,255,.85)';
	c.beginPath();
	c.moveTo(x - w * 0.7, y - w * 0.12);
	c.quadraticCurveTo(x - w * 0.35, y - w * 0.3, x + w * 0.05, y - w * 0.2);
	c.quadraticCurveTo(x - w * 0.3, y - w * 0.17, x - w * 0.7, y - w * 0.12);
	c.fill();
}

// ---------- rolling snowball ----------

/** How far behind it the groove of a snowball can be seen, for a ball of radius 1. */
const GROOVE = 6;
/** Small lumps on its round edge: where, how wide and how high. */
const LUMPS = [[0.3, 0.3, 0.06], [1.5, 0.22, 0.045], [2.5, 0.34, 0.065], [3.9, 0.24, 0.05], [5, 0.3, 0.06]] as const;

/**
 * A snowball rolling over the slope, resting on (x, y) with radius r. `rot` turns it, `dir` is the way it rolls (1 right,
 * -1 left). It leaves a groove behind it and throws up snow.
 */
export function drawSnowball(c: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, dir: number) {
	const cy = y - r;
	const back = x - dir * r * GROOVE;
	const groove = c.createLinearGradient(x, 0, back, 0);
	groove.addColorStop(0, 'rgba(110,150,205,.5)');
	groove.addColorStop(1, 'rgba(110,150,205,0)');
	c.fillStyle = groove;
	c.beginPath();
	c.moveTo(x, y - r * 0.3);
	c.lineTo(back, y - r * 0.16);
	c.lineTo(back, y + r * 0.1);
	c.lineTo(x, y + r * 0.24);
	c.fill();
	shade(c, x + r * 0.2, y + 1.5, r * 1.05, r * 0.3);
	// snow thrown up behind it
	c.lineWidth = 1;
	c.strokeStyle = INK;
	for (let i = 0; i < 4; i++) {
		const k = (((rot * dir * 0.35 + i * 0.25) % 1) + 1) % 1;
		const [px, py, pr] = [x - dir * r * (0.85 + k * 1.1), y - r * (0.2 + Math.sin(k * Math.PI) * (0.35 + (i % 2) * 0.3)), r * (0.2 - k * 0.1)];
		c.globalAlpha = Math.min(1, (1 - k) * 2);
		c.fillStyle = SNOW;
		ell(c, px, py, pr, pr);
		c.stroke();
	}
	c.globalAlpha = 1;
	const path = () => {
		c.beginPath();
		for (let i = 0; i < 64; i++) {
			const a = (i / 64) * Math.PI * 2;
			let far = 1;
			for (const [at, wide, high] of LUMPS) {
				const off = Math.abs(Math.atan2(Math.sin(a - at - rot), Math.cos(a - at - rot)));
				if (off < wide) far = Math.max(far, 1 + high * Math.cos((off / wide) * (Math.PI / 2)));
			}
			c.lineTo(x + Math.cos(a) * r * far, cy + Math.sin(a) * r * far);
		}
		c.closePath();
	};
	// a twig it has rolled over
	const twig = rot + 0.7;
	for (const [width, color] of [[3.2, INK], [1.4, '#8a5f3e']] as const) {
		c.strokeStyle = color;
		c.lineWidth = width;
		c.lineCap = 'round';
		c.beginPath();
		c.moveTo(x + Math.cos(twig) * r * 0.7, cy + Math.sin(twig) * r * 0.7);
		c.lineTo(x + Math.cos(twig + 0.1) * r * 1.34, cy + Math.sin(twig + 0.1) * r * 1.34);
		c.moveTo(x + Math.cos(twig + 0.06) * r * 1.12, cy + Math.sin(twig + 0.06) * r * 1.12);
		c.lineTo(x + Math.cos(twig + 0.3) * r * 1.28, cy + Math.sin(twig + 0.3) * r * 1.28);
		c.stroke();
	}
	path();
	fill(c, SNOW);
	inside(c, path, () => {
		c.fillStyle = SNOW_SHADE;
		c.beginPath();
		c.arc(x, cy, r * 2, 0, Math.PI * 2);
		c.arc(x - r * 0.32, cy - r * 0.32, r * 1.04, 0, Math.PI * 2, true);
		c.fill();
		// layers of packed snow, which show how it turns
		c.strokeStyle = '#7f9fc6';
		c.lineWidth = 1.4;
		c.lineCap = 'round';
		for (const [at, far, wide] of [[0, 0.62, 1.1], [2.2, 0.5, 1.3], [4.2, 0.66, 1], [1.2, 0.24, 1.6]]) {
			c.beginPath();
			c.arc(x, cy, r * far, rot + at, rot + at + wide);
			c.stroke();
		}
	});
	path();
	outline(c, 1.9);
}

// ---------- jump pad ----------

/** Draw on to the last point, softly past the ones before it. */
function flow(c: CanvasRenderingContext2D, points: readonly XY[]) {
	for (let i = 0; i < points.length - 1; i++) {
		const [[x, y], [p, q]] = [points[i], points[i + 1]];
		if (i === points.length - 2) c.quadraticCurveTo(x, y, p, q);
		else c.quadraticCurveTo(x, y, (x + p) / 2, (y + q) / 2);
	}
}

const PILLOW = '#2b66e0';
/** Its left corner, and the way from there to the far one, the right one, the near one and back. */
const CORNER: XY = [-36.4, 0.4];
const SIDES: readonly (readonly XY[])[] = [
	[[-29.6, -2.6], [-22.6, -15.6], [-8.4, -20], [-0.6, -20.4], [4.6, -23.8]],
	[[8.6, -19.8], [18.6, -19.4], [28.4, -11.6], [30, -7.4], [36.6, -6.2]],
	[[30.6, -2.6], [23.4, 6.4], [7.4, 11.8], [0.4, 11.6], [-4.4, 16]],
	[[-8, 11.6], [-20.4, 11.6], [-29.4, 5.4], [-30.6, 2.8], CORNER],
];
/** Where its upper and lower half are sewn together, from the left corner past the near one to the right one. */
const SEAM: readonly (readonly XY[])[] = [
	[[-26, 1.6], [-12.4, 6], [-4.4, 16]],
	[[1.6, 5.4], [18.6, -1.4], [36.6, -6.2]],
];
/** The folds that run in from its corners. */
const FOLDS: readonly (readonly [from: XY, past: XY, to: XY])[] = [
	[[-31, -0.4], [-27.4, -2], [-23.4, -1.6]],
	[[-29.4, 1], [-26, 0.8], [-22.8, 2]],
	[[31.6, -6], [28, -7.8], [24.4, -7.2]],
	[[29.8, -4.4], [27, -5], [24, -3.8]],
	[[-5.2, 11.6], [-5, 8.4], [-7, 5.8]],
	[[-2.8, 10.8], [-1, 8.2], [-1, 6]],
];

/** The jump pad: a pillow with a target on it that lies on the snow, with its middle at (x, y), in the blue of his canopy. Once he has hit it, its snow is gone. */
export function drawJumpPad(c: CanvasRenderingContext2D, x: number, y: number, hit = false) {
	const path = () => {
		c.beginPath();
		c.moveTo(...CORNER);
		for (const side of SIDES) flow(c, side);
		c.closePath();
	};
	const seam = () => {
		c.beginPath();
		c.moveTo(...CORNER);
		for (const way of SEAM) flow(c, way);
	};
	c.save();
	c.translate(x, y);
	shade(c, 6, 6.4, 33, 10);
	path();
	fill(c, PILLOW);
	inside(c, path, () => {
		// its lower half, the side away from the light, and the light on it
		seam();
		c.lineTo(40, 30);
		c.lineTo(-40, 30);
		c.closePath();
		fill(c, '#1b3f9e');
		c.beginPath();
		c.moveTo(13, -30);
		c.bezierCurveTo(27, -16, 21, -4, 5.6, 9);
		c.bezierCurveTo(17, 1.6, 27, -4, 36.6, -6.2);
		c.lineTo(40, -30);
		c.closePath();
		fill(c, '#2554c4');
		soft(c, [[-28, -3.4], [-20.6, -13], [-8, -18.8], [1.6, -18.6], [-8.4, -14.6], [-17.4, -7.6], [-22.6, -1.6]]);
		fill(c, '#6f9ffa');
		for (const [k, color] of [[1, SNOW], [0.76, PILLOW], [0.5, SNOW], [0.22, PILLOW]] as const) {
			c.beginPath();
			c.ellipse(0.4, -6.8, 15.6 * k, 6.9 * k, -0.06, 0, Math.PI * 2);
			fill(c, color);
		}
	});
	seam();
	outline(c, 1.5);
	path();
	outline(c, 1.9);
	c.strokeStyle = '#132c73';
	c.lineWidth = 1.2;
	for (const [from, past, to] of FOLDS) {
		c.beginPath();
		c.moveTo(...from);
		c.quadraticCurveTo(...past, ...to);
		c.stroke();
	}
	drifted(c, -32, -12, 10.2);
	drifted(c, 8, 28, 9.8);
	if (!hit) snowOn(c);
	c.restore();
}
/** Snow has fallen on its far side. */
function snowOn(c: CanvasRenderingContext2D) {
	const snow = () => soft(c, [[6.6, -20.6], [12, -23.4], [21.6, -22], [28.6, -16], [33, -8.6], [29.8, -7.4], [26.6, -11.8], [22.4, -10], [18.6, -15.4], [13.4, -13.6], [11, -18.2]]);
	snow();
	fill(c, SNOW);
	inside(c, snow, () => {
		soft(c, [[8, -18], [14, -17.8], [20, -14.6], [26, -13.6], [32.6, -8.6], [30, -4], [20, -7], [10, -11]]);
		fill(c, SNOW_SHADE);
	});
	snow();
	outline(c, 1.4);
}

// ---------- speed ice ----------

/** The edge of the puddle. */
const PUDDLE: readonly XY[] = [[-33.6, -1.7], [-29.4, -10.9], [-18.5, -8.4], [-12.6, -16], [0.8, -10.9], [8.4, -16.8], [21, -13.4], [21.8, -6.7], [33.6, -5.9], [33.6, 4.2], [22.7, 6.7], [16.8, 14.3], [4.2, 10.1], [-5, 15.1], [-17.6, 12.6], [-20.2, 5.9], [-31.1, 6.7]];
/** Two drops that froze beside it: their middle, and how wide and high they are. */
const DROPS = [[33, 11.6, 3.8, 2.2], [-33.4, -12.4, 2.9, 1.7]] as const;

/** Speed ice: a frozen puddle, with its middle at (x, y). */
export function drawSpeedIce(c: CanvasRenderingContext2D, x: number, y: number) {
	const path = () => soft(c, PUDDLE);
	/** The same line, moved down and made larger or smaller. */
	const like = (down: number, wide: number, high: number) => {
		c.save();
		c.translate(0, down);
		c.scale(wide, high);
		path();
		c.restore();
	};
	const ice = () => like(2.8, 1, 1);
	c.save();
	c.translate(x, y);
	// the snow round it stands a little higher
	like(2.6, 1.07, 1.12);
	fill(c, 'rgba(110,150,200,.34)');
	like(-0.2, 1.09, 1.16);
	fill(c, SNOW);
	for (const [dx, dy, rx, ry] of DROPS) {
		for (const [more, color] of [[1.9, SNOW], [0, '#8fd0fb']] as const) {
			c.beginPath();
			c.ellipse(dx, dy, rx + more, ry + more * 0.8, 0, 0, Math.PI * 2);
			fill(c, color);
		}
		outline(c, 1.3);
		c.fillStyle = SNOW;
		ell(c, dx - rx * 0.3, dy - ry * 0.25, rx * 0.36, ry * 0.3);
	}
	// the ice lies lower than the snow, so one sees the side of the hole at the top
	path();
	fill(c, '#2366b4');
	inside(c, path, () =>
		inside(c, ice, () => {
			// frost along its edge, and clearer toward the middle
			ice();
			fill(c, '#e4f4ff');
			like(2.7, 0.9, 0.87);
			fill(c, '#8fd0fb');
			like(2.8, 0.7, 0.62);
			fill(c, '#5db3f3');
			for (const [sx, w] of [[-26, 6], [-16.6, 2.2]]) {
				poly(c, [[sx, 18], [sx + 13, -18], [sx + 13 + w, -18], [sx + w, 18]]);
				fill(c, 'rgba(255,255,255,.72)');
			}
		}),
	);
	path();
	outline(c, 1.8);
	c.restore();
}
