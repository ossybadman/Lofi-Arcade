import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIG, drawBigLofi, FLAG, ROOM } from '../src/games/big-lofi.js';
import { LINES } from '../src/games/lofi-lines.js';
import { ITEMS, type ItemId } from '../src/games/outfit.js';
import { Paper, standInBrowser } from './paper.js';
import { inside } from './spots.js';
import { clear, CLOTH, covers, folded, halves, HATS, loops, printed, wearing, wide, within, type XY } from './wearing.js';

standInBrowser();
const PICTURE = {} as CanvasImageSource;
/** The big Lofi as he stands beside the words, in the units of his picture, which is 428 wide. */
const big = (coin = false) => {
	const paper = new Paper();
	drawBigLofi(paper.getContext() as CanvasRenderingContext2D, coin, PICTURE);
	return paper;
};
/** The same point in his own units, for the lines traced from the picture. */
const his = ([x, y]: XY): XY => [(x - FLAG.x) / FLAG.s, (y - FLAG.y) / FLAG.s];

/** Read from the official picture: the tips of his hair, the middle of his eyes, and points on every part of him. The left one of two is first. */
const HAIR: XY[] = [[222, 122], [286, 124.5], [211, 136], [296, 139]];
const EYES: XY[] = [[229, 163], [257, 163]];
const SPOTS: Record<'chest' | 'upper' | 'fore' | 'fists' | 'thighs' | 'shins' | 'feet', XY[]> = {
	chest: [[250, 262], [270, 300]],
	upper: [[190, 262], [345, 262]],
	fore: [[125, 250], [370, 320]],
	fists: [[60, 209], [325, 362]],
	thighs: [[170, 375], [290, 440]],
	shins: [[155, 455], [292, 540]],
	feet: [[150, 512], [320, 628]],
};
const ICE: XY = [100, 560];

test('with nothing on, the big Lofi is the official picture and nothing else', () => {
	const paper = wearing([], () => big());
	assert.deepEqual(paper.pictures, [[PICTURE, 428, 657.65, 1]]);
	assert.equal(paper.shapes.length + paper.lines.length + paper.clips.length + paper.pens.length, 0);
});

test('hats are over all of his hair, goggles are over his eyes, and neither is bigger than his head needs', () => {
	for (const [id, [colors, most]] of Object.entries(HATS) as [ItemId, [string[], number]][]) {
		const paper = wearing([id], () => big());
		for (const spot of HAIR) assert.ok(covers(paper, spot, ...colors), `${id}: hair at ${spot} is outside`);
		for (const spot of EYES) assert.ok(!covers(paper, spot, ...colors), `${id}: an eye at ${spot} is covered`);
		assert.ok(wide(loops(paper, colors[0])[0]) < wide(HAIR) * most, `${id}: ${wide(loops(paper, colors[0])[0]).toFixed(1)} wide`);
	}
	for (const [id, glass] of [['goggles', '#f4f8ff'], ['shades', '#10141f']] as const) {
		const paper = wearing([id], () => big());
		for (const eye of EYES) assert.ok(covers(paper, eye, glass), `${id}: ${eye}`);
		assert.ok(wide(loops(paper, glass).flat()) < 80, `${id}: ${wide(loops(paper, glass).flat()).toFixed(1)} wide`);
	}
});

test('shirts are on his chest and his arms and pants on his legs, also on the one he has up', () => {
	const covered: [ItemId, (keyof typeof SPOTS)[]][] = [
		['tee', ['chest', 'upper']], ['sweater', ['chest', 'upper', 'fore']], ['parka', ['chest', 'upper', 'fore']],
		['hoodie', ['chest', 'upper', 'fore']], ['fleece', ['chest', 'upper', 'fore']], ['jersey', ['chest', 'upper']], ['hoops', ['chest']],
		['pants', ['thighs', 'shins']], ['track', ['thighs', 'shins']], ['overalls', ['chest', 'thighs', 'shins']], ['shorts', ['thighs']],
	];
	for (const [id, parts] of covered) {
		const paper = wearing([id], () => big());
		for (const [part, spots] of Object.entries(SPOTS)) for (const spot of spots) {
			// the bib leaves his lower chest free on one side
			if (id === 'overalls' && part === 'chest') continue;
			assert.equal(covers(paper, spot, CLOTH[id]!), parts.includes(part as 'chest'), `${id}: ${part} at ${spot}`);
		}
		assert.ok(!covers(paper, ICE, CLOTH[id]!) && EYES.every((eye) => !covers(paper, eye, CLOTH[id]!)), `${id}: his ice and his face stay free`);
	}
});

test('the shade on the leg he has up never folds over itself, and only the other leg has a pocket', () => {
	const shade = loops(wearing(['pants'], () => big()), '#754919');
	assert.ok(shade.length === 3 && !shade.some(folded), String(shade.map(folded)));
	const seams = wearing(['overalls'], () => big()).pens.filter(({ color }) => color === '#c3d7f2').flatMap((pen) => pen.loops);
	assert.equal(seams.length, 3, 'two lines on the bib, and one pocket');
	// a shirt under them never looks out beside his hip
	assert.ok(!covers(wearing(['sweater', 'overalls'], () => big()), [331.5, 400], CLOTH.sweater!));
});

test('his gloves are on both hands and his boots on both feet, whole', () => {
	const gloves = wearing(['gloves'], () => big());
	assert.ok(gloves.colors.includes('#e2483d'));
	for (const fist of SPOTS.fists) assert.ok(gloves.lines.some(([from]) => inside(from, ...his(fist))), `the hand at ${fist}`);
	// his fingers go round the pole, which stays as it is
	assert.ok(!gloves.lines.some(([from]) => inside(from, ...his([78, 215]))), 'no paint on the pole');
	const boots = wearing(['boots'], () => big());
	const feet: XY[][] = [
		[[84, 500], [81, 506], [88, 510], [110, 516], [140, 520], [186, 520], [189, 508], [150, 498], [120, 492], [108, 493]],
		[[283, 612], [288, 626], [296, 638], [312, 641], [334, 634], [348, 629], [344, 617], [332, 606]],
	];
	for (const spot of feet.flat()) assert.ok(covers(boots, spot, '#8a5a2b'), `his foot shows at ${spot}`);
	const sneakers = wearing(['sneakers'], () => big());
	for (const spot of feet.flat()) assert.ok(covers(sneakers, spot, '#ff7a59', '#f4f8ff'), `his foot shows at ${spot}`);
	// his toes look out of his slides
	const slides = wearing(['slides'], () => big());
	for (const spot of [[157, 509], [309, 613]] as XY[]) assert.ok(covers(slides, spot, '#f4f8ff'), `no strap at ${spot}`);
	for (const spot of [[126, 507], [111, 502], [93, 504], [315, 632], [332, 629], [344, 625]] as XY[]) assert.ok(!covers(slides, spot, '#f4f8ff'), `the strap is over his toe at ${spot}`);
	// a mitten is of one piece, and goes round the pole with his hand
	const mittens = wearing(['mittens'], () => big());
	for (const fist of SPOTS.fists) assert.ok(covers(mittens, fist, '#3f74e8'), `the mitten at ${fist}`);
});

test('he is dressed in the right order: his cape behind him, his face over his hood, and his hat over all', () => {
	const paper = wearing(['cape', 'parka', 'goggles', 'beanie'], () => big());
	const at = (color: string) => paper.shapes.findIndex((s) => s.color === color);
	const [him, face] = paper.beneath;
	assert.equal(paper.beneath.length, 2, 'the picture, and his head once more');
	const order = [at('#2b66e0'), him, at(CLOTH.parka!), at('#c4772e'), face, at('#f4f8ff'), at('#3f74e8')];
	assert.ok(order[0] >= 0 && order[0] < order[1] && order.every((v, i) => !i || v >= order[i - 1]), String(order));
	const [head] = paper.clips.at(-1)!;
	for (const spot of [...EYES, [222, 125], [250, 230]] as XY[]) assert.ok(inside(head, ...his(spot)), `${spot} is his head`);
	for (const spot of [...SPOTS.chest, ...SPOTS.upper]) assert.ok(!inside(head, ...his(spot)), `${spot} is not`);
	assert.equal(wearing(['cap'], () => big()).pictures.length, 1, 'only when there is a need');
});

test('the collar of his cape closes right under his beard, which hangs over it', () => {
	const paper = wearing(['cape'], () => big());
	const [, collar] = paper.shapes.flatMap(({ color, loops }, i) => (color === '#2b66e0' ? [{ at: i, line: loops[0] as XY[] }] : []));
	assert.ok(paper.beneath.length === 2 && paper.beneath[1] > collar.at, 'his head is painted once more over it');
	const [head] = paper.clips.at(-1)!;
	const free = (x: number, y: number) => within(collar.line, [x, y]) && !inside(head, ...his([x, y]));
	for (let x = 222; x <= 306; x += 6) {
		const [shows, hidden] = [0, 1].map((under) => Array.from({ length: 160 }, (_, i) => 180 + i).filter((y) => (under ? within(collar.line, [x, y]) && !free(x, y) : free(x, y))).length);
		assert.ok(shows >= 8 && hidden <= 12, `at ${x}: ${shows} of it show, and ${hidden} are under his beard`);
	}
	const [x, y, r] = paper.ovals[0];
	assert.ok(!inside(head, ...his([x, y - r + 2])), 'its button is whole');
	for (const over of ['cape', 'pack', 'medal'] as const) {
		const { gap } = clear(wearing(['tee', over], () => big()))!;
		assert.ok(gap > (over === 'medal' ? 1.5 : 4), `the drop on his shirt is ${gap.toFixed(1)} under his ${over}`);
	}
});

test('the outlines of all he wears are as fine as those of a shirt', () => {
	const outline = (id: ItemId, color: string) => {
		const paper = wearing([id], () => big());
		const at = paper.shapes.findIndex((s) => s.color === color);
		const pen = paper.pens.find(({ loops }) => String(loops[0]) === String(paper.shapes[at].loops[0]))!;
		// when it is drawn first, the cloth covers its inner half
		return pen.under > at ? pen.width : pen.width / 2;
	};
	const shirt = outline('tee', CLOTH.tee!);
	for (const [id, color] of [['cap', '#24345e'], ['beanie', '#3f74e8'], ['crown', '#ffcf4a'], ['helmet', '#ff6b35'], ['goggles', '#f4f8ff'], ['cape', '#2b66e0'], ['pack', '#2b3142'], ['parka', '#9c571d'], ['furhat', '#8a5a2b'], ['phones', '#8b5cf6'], ['medal', '#ffcf4a'], ['bag', '#1fb5a8']] as const) {
		const wide = outline(id, color);
		assert.ok(Math.abs(wide - shirt) < 0.7, `${id}: ${wide.toFixed(1)}, and a shirt has ${shirt.toFixed(1)}`);
	}
});

test('what is on his trunk stays behind the arm on his hip, the leg he has up and his ice', () => {
	const [line, rule] = wearing(['tee'], () => big()).clips[0];
	assert.equal(rule, 'evenodd');
	for (const spot of [[350, 260], [325, 362], [160, 400], [150, 512], ICE] as XY[]) assert.ok(inside(line.slice(line.indexOf('z') + 1), ...his(spot)), `${spot} is in front`);
	for (const spot of [...SPOTS.chest, [290, 440], [292, 540]] as XY[]) assert.ok(!inside(line.slice(line.indexOf('z') + 1), ...his(spot)), `${spot} is not`);
});

test('what is on his shirt is clear of the hand on his hip, also in mittens and gloves', () => {
	const hidden: string[] = [];
	for (const shirt of ['tee', 'hoodie', 'hoops'] as const) for (const over of [[], ['medal'], ['cape'], ['pack'], ['ring'], ['bag', 'medal']] as ItemId[][]) for (const hands of [[], ['mittens'], ['gloves']] as ItemId[][]) {
		const paper = wearing([shirt, ...over, ...hands], () => big());
		const [line] = paper.clips.find(([, rule]) => rule === 'evenodd')!;
		const nearer = line.slice(line.indexOf('z') + 1);
		const print = printed(paper, shirt);
		const under = print.filter((spot) => inside(nearer, ...his(spot)) || covers(paper, spot, '#3f74e8')).length;
		if (under) hidden.push(`${[shirt, ...over, ...hands].join(', ')}: ${under} of ${print.length}`);
	}
	assert.deepEqual(hidden, []);
});

test('the swim ring goes round his waist, lies on the leg he has up, and is under his arm', () => {
	const paper = wearing(['ring', 'pants'], () => big()), [back, front] = halves(paper);
	assert.ok(back.at < paper.beneath[0] && paper.beneath[0] <= front.at, 'one half behind him, one half in front');
	const legs = paper.shapes.flatMap(({ color }, i) => (color === CLOTH.pants ? [i] : []));
	assert.ok(Math.max(...legs) < front.at, 'over the pants on both legs');
	const [line] = paper.clips.filter(([, rule]) => rule === 'evenodd').at(-1)!;
	const nearer = line.slice(line.indexOf('z') + 1);
	assert.ok(inside(nearer, ...his([350, 330])) && inside(nearer, ...his([325, 362])), 'under his arm and his hand');
	assert.ok(!inside(nearer, ...his([170, 350])), 'not under his thigh');
	// it is as wide as he is there, and it rests on his thigh, which is highest at 335
	const sides: [XY, XY] = [[205, 312], [306, 330]];
	for (const [i, [side, y]] of sides.entries()) {
		const way = i ? 1 : -1;
		let x = 255;
		while (!within(front.white, [x, y]) && x > 0 && x < 428) x += way * 0.5;
		assert.ok((x - side) * way > -3 && (x - side) * way < 26, `${((x - side) * way).toFixed(1)} between his ${i ? 'right' : 'left'} side and the ring`);
	}
	const low = Math.max(...front.white.filter(([x]) => x > 150 && x < 190).map(([, y]) => y));
	assert.ok(low > 335 && low < 362, `it lies on his thigh: ${low.toFixed(1)}`);
});

test('after a new best he lifts the Sui coin in what he wears', () => {
	const bare = wearing([], () => big(true));
	assert.ok(!bare.pictures.length && !bare.shapes.length && !bare.ovals.length, 'only the lines of the drawing');
	assert.deepEqual(bare.lines.map(([from]) => from), [...Object.values(LINES.coin), ...Object.values(LINES.up)]);
	const at = ([x, y]: XY): XY => [BIG.x + x * BIG.s, BIG.y + y * BIG.s];
	const paper = wearing(['tee', 'pants', 'crown'], () => big(true));
	assert.ok(covers(paper, at([0, -88]), CLOTH.tee!) && covers(paper, at([-8, -46]), CLOTH.pants!) && covers(paper, at([-4.5, -118]), '#ffcf4a'));
});

test('each of the things shows on him, and nothing of it is cut off', () => {
	for (const coin of [false, true])
		for (const { id } of ITEMS) {
			const paper = wearing([id], () => big(coin));
			const [left, right, top, bottom] = paper.reach();
			const where = `${id}${coin ? ' with the coin' : ''}: ${[left, right, top, bottom].map((v) => v.toFixed(0))}`;
			assert.ok(paper.shapes.length, where);
			assert.ok(left > ROOM.x && right < ROOM.x + ROOM.w && top > ROOM.y && bottom < ROOM.y + ROOM.h, where);
		}
});
