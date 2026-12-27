import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANGEL, PRINT, SHORE } from '../src/components/snow-angel.js';
import { corners, seen } from './spots.js';

/** Spots read straight from the official picture, pixel by pixel. Nothing means the snow shows there. */
const PICTURE: Record<string, [x: number, y: number][]> = {
	nothing: [[-74.6, -3.9], [-30.6, -61.9], [46.8, -9.4], [-43.8, 34.6], [-54.7, -13.5], [8.4, 51], [-72.9, -40.5], [50.6, 7], [-60.9, 19.7]],
	'#ffffff': [[-13.7, -31.6], [1.6, -27.1], [-54.1, 62.6], [-13.4, -43.7], [-7.5, -54.5], [-43.1, -40.7], [48.3, 60.1], [15.6, -32.4]],
	'#629bd8': [[-20.1, -39.9], [-68.9, 61.4], [-48, -42.6], [42.1, -45], [48, 67.4], [59.9, 63.2], [-54.3, 68.9], [0.8, -37.8]],
	'#a5c8f0': [[-50.9, -42.6], [50.1, 66.4], [-58.6, 68.2], [43, -40.1]],
	'#fcc121': [[21.2, 5.1], [-25.1, 11.1], [-40.2, -30.2], [-5.3, 5.1], [-19.6, -5.1], [9.8, 0.1], [21.9, -19.7], [-30.2, -21.4]],
	'#fe9d23': [[22.9, -26.8], [32.3, -19.3], [23, 12.8], [-26.1, 24.3], [-2.5, 17.5], [-3.9, -13.6], [-36.8, -20.2], [42.9, -33.1]],
	'#e48b12': [[30.8, 18.5], [18.5, 22], [21.5, 19.5], [25.6, 19.8]],
	'#dd9641': [[18.7, -41.8], [13.4, -54.8], [-17.3, -57.8], [8.4, -60.5]],
	'#c2802e': [[-6.5, -17.1], [-23.3, -36.3], [21.3, -39.4], [-21.7, -49.1], [-4.3, -61.1], [16.3, -50.9], [-19.4, -22.6], [15.3, -24.8]],
	'#9d6527': [[26.6, 48.3], [43.6, 52], [-7.8, 27.1], [-54.4, 57.7], [18, 38.8], [-39.4, 47.5], [-23.8, 33.6], [36.8, 41.5]],
	'#764816': [[6.7, 34.6], [20.1, 47.3], [-44.9, 59.2], [-18, 39], [-29.4, 46.8], [44.7, 58.2], [30.8, 55.7], [-8.6, 31.5]],
	'#fef8e8': [[-20.8, 42.2], [18.6, 42.6], [32.5, 53], [-26.1, 46.3]],
	'#d2d3d6': [[-4.8, -28.1], [12.1, -44.9], [-7.3, -30.1], [-7.5, -39.1]],
	'#d6e0ea': [[-14.6, -25.1], [-17.8, -33.5], [-19.1, -30.4], [-57.6, 58.2]],
	'#26333d': [[7, -34.5], [9.7, -39], [-2.1, -34.7], [4.1, -36.2]],
	'#0c101a': [[5.8, -51.4], [5.2, -47.7], [-3.4, -47.6], [8.6, -48.4], [-2.1, -44.6], [24.8, -9.2], [0.9, 10.1], [-10.4, -38.4], [-5.2, -44.9]],
};

test('Lofi, making a snow angel: every spot has the color it has in the official picture', () => {
	for (const [color, list] of Object.entries(PICTURE)) for (const [x, y] of list) assert.equal(seen(ANGEL, x, y), color, `at ${x}, ${y}`);
});

test('the shape he makes lies on the snow and never runs over its edge', () => {
	const near = (x: number, y: number) => {
		let turns = 0, least = Infinity;
		SHORE.forEach(([ax, ay], i) => {
			const [bx, by] = SHORE[(i + 1) % SHORE.length];
			if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) turns++;
			const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
			least = Math.min(least, Math.hypot(ax + k * (bx - ax) - x, ay + k * (by - ay) - y));
		});
		return turns % 2 ? least : -least;
	};
	for (const [color, d] of [...PRINT, ...ANGEL]) for (const [x, y] of corners(d).flat()) assert.ok(near(x, y) > 3, `${color} at ${x}, ${y}: ${near(x, y).toFixed(1)}`);
});

test('the pause picture comes with the page, so it is small', () => {
	assert.ok(JSON.stringify([ANGEL, PRINT]).length < 90_000, String(JSON.stringify([ANGEL, PRINT]).length));
});
