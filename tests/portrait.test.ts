import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LINES } from '../src/games/lofi-lines.js';
import { keepOnly, wear } from '../src/games/outfit.js';
import { HOP, Portrait } from '../src/games/portrait.js';
import { Paper, standInBrowser } from './paper.js';

/** Where he stands in the picture, how big he is, and how high his hat may reach. */
function him(w: number, h: number, since = 9) {
	standInBrowser();
	const paper = new Paper();
	new Portrait().draw(paper.getContext() as never, w, h, 0, since);
	const [, [across, , , down, x, y]] = paper.stamps.find(([from]) => from === LINES.stand.ink)!;
	const [sx, sy] = [across * 20, down * 20];
	return { x, y, sx, sy, hat: y - 129 * sy, paper };
}
/** The account menu on a desktop, on a phone, and on a phone held sideways. */
const SIZES = [[208, 410], [343, 150], [288, 140], [150, 270]];

test('Lofi stands whole in his picture, hat and all, as big as it allows', () => {
	keepOnly(() => false);
	for (const [w, h] of SIZES) {
		const { x, y, sx, sy, hat } = him(w, h);
		const at = `${w} by ${h}`;
		assert.ok(hat >= 0 && y + 6 * sy < h, `${at}: from ${hat.toFixed(0)} to ${y.toFixed(0)}`);
		assert.ok(x - 47 * sx >= 0 && x + 47 * sx <= w, `${at}: ${(94 * sx).toFixed(0)} wide`);
		assert.ok(129 * sy > h * 0.7 || 94 * sx > w * 0.7, `${at}: he is too small`);
	}
});

test('he hops when he puts something on, stays in the picture, and is back on the snow after it', () => {
	for (const [w, h] of SIZES) {
		const still = him(w, h);
		const top = him(w, h, HOP / 2);
		assert.ok(top.y < still.y - 4 * still.sy, 'he is up in the air');
		assert.ok(top.hat >= 0, `${w} by ${h}: ${top.hat.toFixed(1)}`);
		assert.ok(Math.abs(him(w, h, HOP * 1.01).y - still.y) < 0.6 * still.sy, 'he is back');
	}
});

test('the picture shows what he wears', () => {
	keepOnly(() => false);
	const colors = () => him(208, 410).paper.colors.filter((color) => color === '#fdc023').length;
	const none = colors();
	wear('parka');
	assert.ok(colors() > none);
	keepOnly(() => false);
});
