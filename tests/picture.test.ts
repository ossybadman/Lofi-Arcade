import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keepPainted } from '../src/lib/picture.js';

/** The parts of a page a small picture needs. Its size and the time are set by hand. */
function page() {
	let [next, resized] = [null as ((now: number) => void) | null, () => {}];
	const drawn: number[][] = [];
	const scales: number[][] = [];
	const canvas = { clientWidth: 200, clientHeight: 100, width: 300, height: 150, getContext: () => ({ setTransform: (...by: number[]) => scales.push(by) }) };
	Object.assign(globalThis, {
		devicePixelRatio: 1.5,
		requestAnimationFrame: (paint: (now: number) => void) => ((next = paint), 7),
		cancelAnimationFrame: (id: number) => id === 7 && (next = null),
		ResizeObserver: class { constructor(on: () => void) { resized = on; } observe() {} disconnect() { resized = () => {}; } },
	});
	const stop = keepPainted(canvas as never, (_c, w, h, t) => drawn.push([w, h, t]));
	return { canvas, drawn, scales, stop, frame: (now: number) => { const paint = next; next = null; paint?.(now); return !!paint; }, resize: () => resized() };
}

test('a small picture is drawn at once, as sharp as the screen, and goes on moving', () => {
	const { canvas, drawn, scales, stop, frame } = page();
	assert.equal(drawn.length, 1);
	assert.deepEqual(drawn[0].slice(0, 2), [200, 100]);
	assert.deepEqual([canvas.width, canvas.height], [300, 150]);
	assert.deepEqual(scales[0], [1.5, 0, 0, 1.5, 0, 0]);
	canvas.clientHeight = 120;
	assert.ok(frame(performance.now() + 2000));
	assert.equal(canvas.height, 180);
	assert.equal(drawn[1][1], 120);
	assert.ok(Math.abs(drawn[1][2] - drawn[0][2] - 2) < 0.2, 'in seconds');
	stop();
	assert.ok(!frame(performance.now() + 3000), 'and stops when it is taken away');
});
