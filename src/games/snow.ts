/**
 * The texture of the whole arcade, in the look of Lofi's website: one fine, even grain on snow, ice, rock, water and sky alike,
 * and the same in the menu, during a run and in a pause. A game lays it on each of its surfaces, so whatever moves past takes
 * its grain along. Lofi, the clouds, all that has an outline, and the panels of the page are plain.
 * The Privacy page has a copy of it.
 */

/** The snow by day and by moonlight, the band of light along its top edge, and its soft patches. */
export const SNOW = '#e8f1fc';
export const SNOW_EDGE = '#c9dbf0';
export const SNOW_PATCH = 'rgba(140,160,195,.16)';

/** How many grains a tile is wide and high. */
export const TILE = 128;

/** The grains of a tile, 0 on average: every one by itself, most a little darker and few clearly lighter. */
export function makeGrain() {
	let seed = 5;
	const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	return Array.from({ length: TILE * TILE }, () => -Math.log(roll() * roll() * roll() * roll()) / 2 - 2);
}

/**
 * The color of a grain, and how much of it there is. The darker ones are navy and the lighter ones are snow: so the snow gets the
 * darker ones only, the night sky the lighter ones only, and it is about as strong on both and on all that lies between.
 */
export const grainColor = (grain: number) => (grain < 0 ? [8, 28, 80, -grain * 10.4] : [232, 241, 252, Math.min(grain, 1.6) * 6]);

function makeTile() {
	const made = document.createElement('canvas');
	made.width = made.height = TILE;
	const c = made.getContext('2d');
	if (!c) return made;
	const image = c.createImageData(TILE, TILE);
	makeGrain().forEach((grain, i) => image.data.set(grainColor(grain), i * 4));
	c.putImageData(image, 0, 0);
	return made;
}

let tile: HTMLCanvasElement | undefined;
const patterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern | null>();
/** The grain, ready to fill with. It is made once, when it is first needed. */
function grainFor(c: CanvasRenderingContext2D) {
	if (!patterns.has(c)) patterns.set(c, c.createPattern((tile ??= makeTile()), 'repeat'));
	return patterns.get(c);
}

/** A plain box, to lay the grain on. */
export function area(x: number, y: number, w: number, h: number) {
	const box = new Path2D();
	box.rect(x, y, w, h);
	return box;
}

/**
 * Lay the grain on a shape. It starts where the canvas has its zero point; when the surface slides, x and y say how far, so it
 * goes along. It takes whole pixels at any scale, so it stays sharp and never shimmers.
 */
export function layGrain(c: CanvasRenderingContext2D, shape: Path2D, x = 0, y = 0) {
	const grain = grainFor(c);
	if (!grain) return;
	const size = Math.max(1, Math.round(Math.min(2, globalThis.devicePixelRatio || 1)));
	const { a, d, e, f } = c.getTransform();
	const pixel = (v: number) => Math.round(v) % (TILE * size);
	grain.setTransform({ a: size / a, d: size / d, e: (pixel(a * x + e) - e) / a, f: (pixel(d * y + f) - f) / d });
	c.imageSmoothingEnabled = false;
	c.fillStyle = grain;
	c.fill(shape);
	c.imageSmoothingEnabled = true;
}

/** Fill a shape with snow and its grain. */
export function fillSnow(c: CanvasRenderingContext2D, shape: Path2D, color = SNOW, x = 0, y = 0) {
	c.fillStyle = color;
	c.fill(shape);
	layGrain(c, shape, x, y);
}

/** One soft patch on the snow. */
export function drawPatch(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
	c.beginPath();
	c.ellipse(x, y, size * 1.4, size * 0.45, 0, 0, Math.PI * 2);
	c.ellipse(x + size * 0.7, y - size * 0.15, size * 0.8, size * 0.35, 0, 0, Math.PI * 2);
	c.fill();
}
