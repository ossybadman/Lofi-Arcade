import { reduceMotion } from '../games/draw';

/** Draws a picture w wide and h high, t seconds after it came onto the page. */
type Draw = (c: CanvasRenderingContext2D, w: number, h: number, t: number) => void;

/**
 * Gives a canvas this many pixels for each of the page's, and tells how wide and high it is with them. It is as big as whole
 * pixels: where a picture ended within one, the color behind it would shine through as a thin line.
 */
export function wholePixels(canvas: HTMLCanvasElement, ratio: number) {
	const [wide, high] = [canvas.clientWidth, canvas.clientHeight].map((size) => Math.max(1, Math.round(size * ratio)));
	if (canvas.width !== wide || canvas.height !== high) [canvas.width, canvas.height] = [wide, high];
	return [wide / ratio, high / ratio] as const;
}

/**
 * Keeps a small picture on the page painted, as sharp as the screen. It moves, unless the player wants less of that. A still
 * one is only painted again when its size changes, or when `changes` calls. Returns how to stop.
 */
export function keepPainted(canvas: HTMLCanvasElement, draw: Draw, changes: (paint: () => void) => () => void = () => () => {}, moves = !reduceMotion) {
	const c = canvas.getContext('2d');
	if (!c) return () => {};
	const start = performance.now();
	let frame = 0;
	const paint = (now = performance.now()) => {
		const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
		const [w, h] = wholePixels(canvas, ratio);
		c.setTransform(ratio, 0, 0, ratio, 0, 0);
		draw(c, w, h, (now - start) / 1000);
		if (moves) frame = requestAnimationFrame(paint);
	};
	const again = () => {
		if (!moves) paint();
	};
	const forget = changes(again);
	const size = new ResizeObserver(again);
	size.observe(canvas);
	paint();
	return () => {
		forget();
		size.disconnect();
		cancelAnimationFrame(frame);
	};
}
