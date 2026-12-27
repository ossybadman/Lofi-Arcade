import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawFigure, hanging, seated, stance, STILL, type Figure } from '../src/games/lofi-figure.js';
import { LINES } from '../src/games/lofi-lines.js';
import { PARTS } from '../src/games/lofi-parts.js';
import { keepOnly } from '../src/games/outfit.js';
import { Paper, standInBrowser } from './paper.js';
import { corners, seen } from './spots.js';

standInBrowser();
keepOnly(() => false);

const REST: Figure = { joints: STILL, arms: [{ lift: 0 }, { lift: 0 }] };
const draw = (figure: Figure, s = 1) => {
	const paper = new Paper();
	const spots = drawFigure(paper.getContext() as CanvasRenderingContext2D, 0, 0, s, figure);
	return { paper, ...spots };
};
/** His outlines as they are painted: his body, his left arm and his right arm. */
const outlines = (paper: Paper) => {
	const all = paper.shapes.filter(({ color }) => color === '#0c101a').map(({ loops }) => loops);
	return [all[0], ...all.slice(-2)];
};
/** The outlines of his legs from the knee down, painted over his body while his knees come toward us: the left one, then the right one. */
const knees = (paper: Paper) => paper.shapes.filter(({ color }) => color === '#0c101a').slice(1, -2).map(({ loops }) => loops[0]);
const span = (loop: [number, number][], i: 0 | 1) => [Math.min(...loop.map((p) => p[i])), Math.max(...loop.map((p) => p[i]))];
/** His feet and his fists: the left foot, the right foot, the left fist, the right fist. */
const hands = (paper: Paper) => paper.shapes.filter(({ color }) => color === '#6298cb').flatMap(({ loops }) => loops);
const middle = (loop: [number, number][]) => [0, 1].map((i) => loop.reduce((sum, p) => sum + p[i], 0) / loop.length);
/** Everything the games let him do. */
const MOVES: [name: string, figure: Figure][] = [];
for (const turn of [-1, -0.4, 0, 0.7, 1])
	for (const crouch of [0, 0.5, 0.8, 1.1])
		for (const lift of [0, 0.5, 1.1, 1.7, 2.3])
			MOVES.push([`riding: turn ${turn}, crouch ${crouch}, lift ${lift}`, { joints: stance({ turn, crouch, bow: crouch, lean: turn * 0.25, torso: turn * 0.1 }), arms: [{ lift, bend: lift / 6 }, { lift: 0.2, bend: 0 }] }]);
for (const back of [-0.25, 0, 0.25])
	for (const legs of [-0.3, 0, 0.35])
		for (const tuck of [0, 0.8]) MOVES.push([`hanging: back ${back}, legs ${legs}, tuck ${tuck}`, hanging({ back, legs, tuck, knee: legs })]);
for (const lean of [-0.3, 0, 0.3]) MOVES.push([`fallen: lean ${lean}`, { joints: seated({ lean }), arms: [{ lift: 0.7 }, { lift: 2 }] }]);

/** Spots read straight from the official standing picture. In it his middle is at x = 0.4. */
const PICTURE: Record<string, [x: number, y: number][]> = {
	nothing: [[-27.2, -5.4], [-18.5, -108.5], [-26.6, -87.5], [-22.8, -117.7]],
	fur: [[-10.6, -92.3], [-8.3, -25.9], [-5.5, -31.4], [-2.5, -81.9], [-6.1, -75.9]],
	skin: [[-20.1, -55.2], [-18.5, -4.8], [-13.7, -5], [-18.3, -57.2]],
	shade: [[-18.5, -81.5], [-6.3, -66.1], [-8.1, -53], [-22.8, -68.3], [-13, -29]],
};

test('our own Lofi: his side, his arm and his foot have the colors of the official picture', () => {
	const names: Record<string, string> = { '#0c101a': 'ink', '#ffffff': 'fur', '#d0d4db': 'shade', '#6298cb': 'skin' };
	const flat = (loops: [number, number][][]) => loops.map((loop) => loop.reduce((d, [x, y], i) => (i ? `${d} ${Math.round(x * 20) - Math.round(loop[i - 1][0] * 20)} ${Math.round(y * 20) - Math.round(loop[i - 1][1] * 20)}` : `${Math.round(x * 20)} ${Math.round(y * 20)}`), '')).join('z');
	const layers = draw(REST).paper.shapes.map(({ color, loops }): [string, string] => [names[String(color)], flat(loops)]);
	for (const [want, spots] of Object.entries(PICTURE)) for (const [x, y] of spots) assert.equal(seen(layers, x - 0.4, y), want, `at ${x}, ${y}`);
});

test('our own Lofi: his head is the official one, line by line', () => {
	const head = Object.entries(PARTS.head);
	const official = Object.entries(LINES.stand);
	let [same, all] = [0, 0];
	for (let x = -10.5; x < 10; x++)
		for (let y = -116; y < -96; y++) {
			const color = seen(head, x - 0.4, y);
			if (color === 'nothing') continue;
			all++;
			if (color === seen(official, x, y)) same++;
		}
	assert.ok(all > 250 && same / all > 0.98, `${same} of ${all} spots`);
	const painted = draw(REST).paper.lines.map(([d]) => d);
	for (const [color, d] of head) assert.ok(painted.includes(d), `the ${color} of his head`);
});

test('our own Lofi: his head is a little bigger than in the picture, so his face shows from far away, and it sits on the same neck', () => {
	const [, [a, b, c, d, e, f]] = draw(REST).paper.stamps.find(([from]) => from === PARTS.head.ink)!;
	const scale = Math.hypot(a, b) * 20;
	assert.ok(scale > 1.1 && scale < 1.2, `${scale}`);
	const neck = [c * -96 * 20 + e, d * -96 * 20 + f];
	assert.ok(Math.hypot(neck[0], neck[1] + 96) < 0.01, `${neck}`);
});

test('our own Lofi: standing still he is what was traced, and his right side is the mirror of his left', () => {
	const { paper } = draw(REST);
	const near = (loop: [number, number][], [x, y]: number[]) => Math.min(...loop.map(([a, b]) => Math.hypot(a - x, b - y)));
	const [[body], [left], [right]] = outlines(paper);
	for (const p of corners(PARTS.side.ink)[0]) for (const m of [1, -1]) assert.ok(near(body, [p[0] * m, p[1]]) < 0.06, `${p}`);
	for (const p of corners(PARTS.arm.ink)[0]) {
		assert.ok(near(left, p) < 0.06, `${p}`);
		assert.ok(near(right, [-p[0], p[1]]) < 0.06, `${p}`);
	}
});

test('our own Lofi: however he moves, his outline is whole and nothing in it tears', () => {
	const still = outlines(draw(REST).paper);
	// the edge of his body under his sleeve cannot be seen, so it may stretch
	const sleeve = ([x, y]: number[]) => Math.abs(x) > 9 && y > -88.5 && y < -84;
	// and so may his legs behind his knees when those are painted over them
	const behind = ([, y]: number[], { joints }: Figure) => joints.knees === 1 && y > -45 && y < -12;
	for (const [name, figure] of MOVES) {
		const parts = outlines(draw(figure).paper);
		assert.deepEqual(parts.map((loops) => loops.length), [1, 1, 1], name);
		parts.forEach(([loop], part) => loop.forEach(([x, y], i) => {
			const step = Math.hypot(x - loop.at(i - 1)![0], y - loop.at(i - 1)![1]);
			assert.ok(step < 4.5 || (!part && (sleeve(still[part][0][i]) || behind(still[part][0][i], figure))), `${name}: a step of ${step.toFixed(1)} at ${still[part][0][i]}`);
		}));
	}
});

test('our own Lofi: he lifts his left and his right arm the same way, from his hip to over his head', () => {
	const fists = (lift: number) => hands(draw({ joints: STILL, arms: [{ lift }, { lift }] }).paper).slice(2, 4).map(middle);
	for (const lift of [0, 0.6, 1.3, 2, 2.6]) {
		const [left, right] = fists(lift);
		assert.ok(Math.abs(left[0] + right[0]) < 0.01 && Math.abs(left[1] - right[1]) < 0.01, `${lift}: ${left} and ${right}`);
	}
	const heights = [0, 0.6, 1.3, 2, 2.6].map((lift) => fists(lift)[0][1]);
	assert.ok(heights.every((y, i) => !i || y < heights[i - 1]), 'higher and higher');
	assert.ok(heights[0] > -60 && heights.at(-1)! < -116, `${heights}`);
});

test('our own Lofi: when he bends his knees his hips go down, and his feet stay on the snow', () => {
	const [tall, low] = [0, 1].map((crouch) => draw({ ...REST, joints: stance({ crouch }) }));
	const feet = (paper: Paper) => hands(paper).slice(0, 2).map(middle);
	feet(tall.paper).forEach(([x, y], i) => assert.ok(Math.hypot(x - feet(low.paper)[i][0], y - feet(low.paper)[i][1]) < 1.5));
	assert.ok(low.head[1] - tall.head[1] > 8, 'his head comes down with them');
});

test('our own Lofi: right down his knees come toward us and never go out to the sides', () => {
	for (const crouch of [0.3, 0.6, 0.9, 1.1]) {
		const { legs } = stance({ crouch, bow: crouch });
		legs.forEach(({ knee, foot }, i) => assert.ok(Math.abs(knee[0]) < Math.abs(foot[0]) + 0.5, `crouch ${crouch}, leg ${i}: his knee at ${knee}, his foot at ${foot}`));
	}
	// his knees are nearer to us than his belly, so they are painted over it, round on top and wider than his feet
	const { paper } = draw({ ...REST, joints: stance({ crouch: 1.1, bow: 0.8 }) });
	const [left, right] = knees(paper);
	const [[top], [, foot]] = [span(left, 1), span(left, 1)];
	assert.ok(top < -30 && foot > -3, `from ${top} to ${foot}`);
	const wide = (from: number, to: number) => {
		const [a, b] = span(left.filter(([, y]) => y > from && y < to), 0);
		return b - a;
	};
	assert.ok(wide(-32, -26) > wide(-14, -11) * 1.2, `${wide(-32, -26)} at the knee, ${wide(-14, -11)} at the foot`);
	assert.ok(span(right, 0)[0] > -2 && span(left, 0)[1] < 2, 'one beside the other');
	// all of him stays about as wide as his feet, so nothing sticks out sideways
	const [out] = span(paper.shapes[0].loops[0].filter(([, y]) => y > -45), 0);
	assert.ok(out > -27, `${out}`);
	assert.equal(knees(draw({ ...REST, joints: stance({ crouch: 0.5 }) }).paper).length, 0, 'riding along he has his legs under him');
});

test('our own Lofi: his shins stay as long and his legs as thick as they are when he bends', () => {
	const shin = ({ knee, foot }: ReturnType<typeof stance>['legs'][0]) => Math.hypot(knee[0] - foot[0], knee[1] - foot[1]);
	const thick = (figure: Figure) => {
		const [body] = outlines(draw(figure).paper);
		const [a, b] = span(body[0].filter(([x, y]) => x < 0 && y > -16 && y < -11), 0);
		return b - a;
	};
	for (const crouch of [0.4, 0.8, 1.1]) {
		const joints = stance({ crouch });
		assert.ok(shin(joints.legs[0]) > 0.75 * shin(STILL.legs[0]), `${shin(joints.legs[0])}`);
		assert.ok(Math.abs(thick({ ...REST, joints }) / thick(REST) - 1) < 0.12, `crouch ${crouch}: ${thick({ ...REST, joints })}, not ${thick(REST)}`);
	}
});

test('our own Lofi: bent over his knees his chest and his head come down, and his neck stays hidden', () => {
	const [up, down] = [0, 1].map((bow) => stance({ crouch: 1, bow }));
	assert.ok(down.chest[1] - up.chest[1] > 10);
	assert.ok(Math.abs(down.chest[1] - down.top[1] - (up.chest[1] - up.top[1])) < 0.01, 'his neck is as long as it was');
	const ducks = draw({ ...REST, duck: 6 });
	assert.ok(Math.abs(ducks.head[1] - draw(REST).head[1] - 6) < 0.01);
});

test('our own Lofi: after a fall he sits in the snow with his legs apart', () => {
	const joints = seated({});
	assert.ok(joints.pelvis[1] > -18, 'low');
	const [left, right] = joints.legs;
	assert.ok(left.foot[0] < -18 && right.foot[0] > 18 && Math.abs(left.foot[1]) < 8);
	const { head } = draw({ ...REST, joints });
	assert.ok(head[1] > -75 && head[1] < -55, `${head}`);
});

test('our own Lofi: his knees, his shins and his feet stay in their lines, however far he bends', () => {
	for (const joints of [stance({ crouch: 1.1, bow: 1 }), stance({ crouch: 1, turn: 0.8, lean: 0.2 }), seated({}), seated({ lean: 0.2, up: 1 })]) {
		const { paper } = draw({ ...REST, joints });
		const [left, right] = knees(paper);
		const skin = paper.shapes.find(({ color }) => color === '#6298cb')!;
		const feet = skin.loops.filter((loop) => loop.length > 12);
		assert.ok(feet.length >= 2);
		for (const foot of feet) {
			const ink = foot[0][0] < 0 ? left : right;
			assert.ok(span(foot, 0)[0] >= span(ink, 0)[0] - 0.05 && span(foot, 0)[1] <= span(ink, 0)[1] + 0.05, 'from side to side');
			const gap = span(ink, 1)[1] - span(foot, 1)[1];
			assert.ok(gap > 0 && gap < 1.6, `a line of ${gap.toFixed(2)} under his toes`);
		}
	}
});

test('our own Lofi: hanging, he keeps hold with both hands, however his body swings', () => {
	const at = hands(draw(hanging({})).paper).slice(2, 4).map(middle);
	assert.ok(at[0][0] < -6 && at[1][0] > 6 && at.every(([, y]) => y < -115), `${at}`);
	for (const back of [-0.2, 0.2]) for (const legs of [-0.3, 0.3]) for (const sink of [-3, 0, 1]) hands(draw(hanging({ back, legs, sink })).paper).slice(2, 4).map(middle).forEach(([x, y], i) => assert.ok(Math.hypot(x - at[i][0], y - at[i][1]) < 2.2, `back ${back}, sink ${sink}: ${x}, ${y}, not ${at[i]}`));
});

test('our own Lofi: when he looks the other way only his head turns, and he stays as wide as he is', () => {
	const [right, left] = [1, -1].map((way) => draw({ ...REST, way }).paper);
	assert.deepEqual(left.shapes, right.shapes);
	const side = (paper: Paper) => Math.sign(paper.lines.find(([d]) => d === PARTS.head.ink)![1]);
	assert.deepEqual([side(right), side(left)], [1, -1]);
});

test('our own Lofi: when he fades, his ink never shows through his fur', () => {
	const { paper } = draw({ ...REST, alpha: 0.4 });
	assert.deepEqual([paper.shapes.length, paper.lines.length, paper.pictures.length], [0, 0, 1]);
	assert.equal(paper.pictures[0][3], 0.4);
});
