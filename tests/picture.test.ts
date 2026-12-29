import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keepPainted, wholePixels } from '../src/lib/picture.js';

/** The parts of a page a small picture needs. Its size and the time are set by hand. */
function page(moves?: boolean) {
	let [next, resized, change] = [null as ((now: number) => void) | null, () => {}, () => {}];
	const drawn: number[][] = [];
	const scales: number[][] = [];
	const canvas = { clientWidth: 200, clientHeight: 100, width: 300, height: 150, getContext: () => ({ setTransform: (...by: number[]) => scales.push(by) }) };
	Object.assign(globalThis, {
		devicePixelRatio: 1.5,
		requestAnimationFrame: (paint: (now: number) => void) => ((next = paint), 7),
		cancelAnimationFrame: (id: number) => id === 7 && (next = null),
		ResizeObserver: class { constructor(on: () => void) { resized = on; } observe() {} disconnect() { resized = () => {}; } },
	});
	const changes = (paint: () => void) => ((change = paint), () => void (change = () => {}));
	const stop = keepPainted(canvas as never, (_c, w, h, t) => drawn.push([w, h, t]), changes, moves);
	return { canvas, drawn, scales, stop, change: () => change(), frame: (now: number) => { const paint = next; next = null; paint?.(now); return !!paint; }, resize: () => resized() };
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

test('a picture is as big as whole pixels: where it ended within one, the color behind it would shine through', () => {
	const phone = { clientWidth: 393, clientHeight: 667, width: 1, height: 1 };
	assert.deepEqual(wholePixels(phone as never, 1.5), [590 / 1.5, 1001 / 1.5]);
	assert.deepEqual([phone.width, phone.height], [590, 1001]);
	// where there is no place for it yet, it still has a pixel
	assert.deepEqual(wholePixels({ clientWidth: 0, clientHeight: 0 } as never, 2), [0.5, 0.5]);
	const { canvas, drawn, frame, stop } = page();
	canvas.clientWidth = 201;
	frame(performance.now() + 20);
	stop();
	assert.deepEqual([canvas.width, drawn[1][0]], [302, 302 / 1.5]);
});

test('a still picture is only painted again when something in it changes, or its size', () => {
	const { drawn, stop, frame, change, resize } = page(false);
	assert.equal(drawn.length, 1);
	assert.ok(!frame(performance.now() + 20), 'it asks for no more pictures');
	change();
	assert.equal(drawn.length, 2);
	resize();
	assert.equal(drawn.length, 3);
	stop();
	change();
	resize();
	assert.equal(drawn.length, 3);
});
