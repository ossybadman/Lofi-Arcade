import { reduceMotion } from '../games/draw';

/** Draws a picture w wide and h high, t seconds after it came onto the page. */
type Draw = (c: CanvasRenderingContext2D, w: number, h: number, t: number) => void;

/**
 * Keeps a small picture on the page painted, as sharp as the screen. It moves, unless the player wants less of that: then it
 * is only painted again when its size changes, or when `changes` calls. Returns how to stop.
 */
export function keepPainted(canvas: HTMLCanvasElement, draw: Draw, changes: (paint: () => void) => () => void = () => () => {}) {
	const c = canvas.getContext('2d');
	if (!c) return () => {};
	const start = performance.now();
	let frame = 0;
	const paint = (now = performance.now()) => {
		const { clientWidth: w, clientHeight: h } = canvas;
		const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
		const [wide, high] = [Math.round(w * ratio), Math.round(h * ratio)];
		if (canvas.width !== wide || canvas.height !== high) [canvas.width, canvas.height] = [wide, high];
		c.setTransform(ratio, 0, 0, ratio, 0, 0);
		draw(c, w, h, (now - start) / 1000);
		if (!reduceMotion) frame = requestAnimationFrame(paint);
	};
	const again = () => {
		if (reduceMotion) paint();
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
