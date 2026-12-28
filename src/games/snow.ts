/**
 * The texture of the whole arcade, in the look of Lofi's website: one fine, even grain. A still sheet of it lies over the
 * page, over skies, ice and cards alike. On white such a sheet hardly shows, so snow has the same grain once more, in blue.
 * Rock and ice that move past would slide along under it: there the game lays the sheet itself, and they take it along.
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

/** The sheet is laid on as "overlay", this strong on Lofi's website too. A browser that cannot do so shows next to nothing. */
export const sheetColor = (grain: number) => (grain < 0 ? [0, 0, 0, -grain * 13.6] : [255, 255, 255, grain * 13.6]);
/** On snow only the darker grains are laid on, in blue and hardly there. */
export const snowColor = (grain: number) => [38, 66, 120, Math.max(0, -grain) * 12.5];

type Color = (grain: number) => number[];

function makeTile(color: Color) {
	const tile = document.createElement('canvas');
	tile.width = tile.height = TILE;
	const c = tile.getContext('2d');
	if (!c) return tile;
	const image = c.createImageData(TILE, TILE);
	makeGrain().forEach((grain, i) => image.data.set(color(grain), i * 4));
	c.putImageData(image, 0, 0);
	return tile;
}

/** Lay the still sheet over the page (.app::after in styles.css). Each grain takes whole pixels of the screen, so it is always sharp. */
export function spreadGrain() {
	const { style } = document.documentElement;
	style.setProperty('--grain', `url(${makeTile(sheetColor).toDataURL()})`);
	const fit = () => {
		const ratio = window.devicePixelRatio || 1;
		style.setProperty('--grain-size', `${(TILE * Math.max(1, Math.round(ratio))) / ratio}px`);
	};
	fit();
	// the ratio changes when the page is zoomed or moves to another screen, and its size with it
	window.addEventListener('resize', fit);
}

const tiles = new Map<Color, HTMLCanvasElement>();
const patterns = new WeakMap<CanvasRenderingContext2D, Map<Color, CanvasPattern | null>>();

/** The grain in a color, ready to fill with. It is made once, when it is first needed. */
function grainFor(c: CanvasRenderingContext2D, color: Color) {
	const tile = tiles.get(color) ?? makeTile(color);
	tiles.set(color, tile);
	const own = patterns.get(c) ?? new Map<Color, CanvasPattern | null>();
	patterns.set(c, own);
	if (!own.has(color)) own.set(color, c.createPattern(tile, 'repeat'));
	return own.get(color);
}

/**
 * Lay the grain on a shape of snow. It starts where the canvas has its zero point; when the snow slides, x and y say how far,
 * so it goes along. It takes whole pixels at any scale, so it stays sharp and never shimmers.
 */
export function layGrain(c: CanvasRenderingContext2D, shape: Path2D, x = 0, y = 0, color: Color = snowColor) {
	const grain = grainFor(c, color);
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

/** Lay the sheet on a shape in a game, in the same way as the snow's grain. */
export function laySheet(c: CanvasRenderingContext2D, shape: Path2D, x = 0, y = 0) {
	c.globalCompositeOperation = 'overlay';
	layGrain(c, shape, x, y, sheetColor);
	c.globalCompositeOperation = 'source-over';
}

/** Take the sheet off the page, for as long as a game lays it itself. */
export const liftSheet = (off: boolean) => document.documentElement.toggleAttribute('data-own-grain', off);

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
