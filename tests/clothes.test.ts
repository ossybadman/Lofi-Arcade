import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawBigLofi } from '../src/games/big-lofi.js';
import { COLORS } from '../src/games/draw.js';
import { drawItem } from '../src/games/item-art.js';
import { drawFigure, hanging, seated, stance, STILL, type Figure } from '../src/games/lofi-figure.js';
import { PARTS } from '../src/games/lofi-parts.js';
import { LINES, OVER } from '../src/games/lofi-lines.js';
import { drawLofi, PAINT, type Pose } from '../src/games/lofi.js';
import { ITEMS, type ItemId } from '../src/games/outfit.js';
import { DROPLET_D } from '../src/games/sui-coin.js';
import { Paper, standInBrowser } from './paper.js';
import { corners, inside, seen, type Lines } from './spots.js';
import { clear, CLOTH, covers, folded, halves, HATS, loops, printed, wearing, wide, within, type XY } from './wearing.js';

standInBrowser();
const drawing = (pose: Pose) => {
	const paper = new Paper();
	drawLofi(paper.getContext() as CanvasRenderingContext2D, 0, 0, 1, { pose, shadow: false });
	return paper;
};
const own = (figure: Figure) => {
	const paper = new Paper();
	drawFigure(paper.getContext() as CanvasRenderingContext2D, 0, 0, 1, figure);
	return paper;
};
const big = () => {
	const paper = new Paper();
	drawBigLofi(paper.getContext() as CanvasRenderingContext2D, false, {} as CanvasImageSource);
	return paper;
};
const POSES = ['stand', 'up'] as const;
const arms = [{ lift: 0.3 }, { lift: 0.3 }] as const;
/** Our own Lofi in the moves he makes. */
const MOVES: Record<string, Figure> = {
	still: { joints: STILL, arms },
	left: { joints: STILL, arms, way: -1 },
	'in a turn': { joints: stance({ turn: 1, crouch: 0.6, lean: 0.27, torso: 0.1 }), arms, head: -0.2 },
	'in a jump': { joints: stance({ crouch: 0.3 }), arms: [{ lift: 2.1, bend: 0.4 }, { lift: 2.1, bend: 0.4 }] },
	'low on speed ice': { joints: stance({ crouch: 1.03, bow: 1.05 }), arms: [{ lift: 0.42, bend: -1.5 }, { lift: 0.42, bend: -1.5 }], duck: 7 },
	'down after a crash': { joints: seated({}), arms: [{ lift: 0.78 }, { lift: 0.78 }] },
	'hanging in a dive': { ...hanging({ back: 0.2, torso: 0.1, legs: 0.3 }), head: 0.15 },
};

// ---------- on his head ----------
/** Read from the official pictures: the tips of his hair, and the middle of his eyes. */
const HEADS: Record<string, { hair: XY[]; eyes: XY[] }> = {
	stand: { hair: [[-2.6, -115.7], [6.5, -115], [-5, -112.4], [9.5, -113]], eyes: [[-1, -108.3], [6, -108.3]] },
	up: { hair: [[-4.5, -118], [8.5, -118], [-7.6, -115], [10.3, -116]], eyes: [[1, -110.6], [7.4, -110.6]] },
};
/** Where a point of his standing head goes on our own Lofi. */
function onHead(paper: Paper) {
	const [, [a, b, c, d, e, f]] = paper.stamps.find(([from]) => from === PARTS.head.ink)!;
	// his head is the official standing one, which has its middle 0.4 further right
	return ([x, y]: XY): XY => [a * (x - 0.4) * 20 + c * y * 20 + e, b * (x - 0.4) * 20 + d * y * 20 + f];
}

test('every hat is over all of his hair and leaves his eyes free, and is no bigger than his head needs', () => {
	for (const [id, [colors, most]] of Object.entries(HATS) as [ItemId, [string[], number]][]) {
		for (const pose of POSES) {
			const paper = wearing([id], () => drawing(pose));
			const { hair, eyes } = HEADS[pose];
			for (const spot of hair) assert.ok(covers(paper, spot, ...colors), `${id}, ${pose}: hair at ${spot} is outside`);
			for (const spot of eyes) assert.ok(!covers(paper, spot, ...colors), `${id}, ${pose}: an eye at ${spot} is covered`);
			const crown = loops(paper, colors[0])[0];
			assert.ok(wide(crown) < wide(hair) * most, `${id}, ${pose}: ${wide(crown).toFixed(1)} wide, his hair ${wide(hair).toFixed(1)}`);
			const over = Math.min(...hair.map(([, y]) => y)) - Math.min(...crown.map(([, y]) => y));
			assert.ok(over > 0.5 && over < 12, `${id}, ${pose}: it is ${over.toFixed(1)} higher than his hair`);
		}
		for (const [name, figure] of Object.entries(MOVES)) {
			const paper = wearing([id], () => own(figure)), on = onHead(paper);
			for (const spot of HEADS.stand.hair) assert.ok(covers(paper, on(spot), ...colors), `${id}, ${name}: hair at ${spot} is outside`);
			for (const spot of HEADS.stand.eyes) assert.ok(!covers(paper, on(spot), ...colors), `${id}, ${name}: an eye at ${spot} is covered`);
		}
	}
});

test('goggles and sunglasses are right over his eyes and no wider than his face', () => {
	for (const [id, glass] of [['goggles', '#f4f8ff'], ['shades', '#10141f']] as const) {
		for (const pose of POSES) {
			const paper = wearing([id], () => drawing(pose));
			for (const eye of HEADS[pose].eyes) assert.ok(covers(paper, eye, glass), `${id}, ${pose}: ${eye}`);
			const all = loops(paper, glass).flat();
			assert.ok(wide(all) < 16.5 && wide(all, 1) < 10, `${id}, ${pose}: ${wide(all).toFixed(1)} by ${wide(all, 1).toFixed(1)}`);
		}
		for (const [name, figure] of Object.entries(MOVES)) {
			const paper = wearing([id], () => own(figure)), on = onHead(paper);
			for (const eye of HEADS.stand.eyes) assert.ok(covers(paper, on(eye), glass), `${id}, ${name}: ${eye}`);
		}
	}
});

/** The middle of the ear that looks at us. */
const EAR: Record<(typeof POSES)[number], XY> = { stand: [-6.3, -108.7], up: [-8.8, -109.5] };

test('headphones go over his hair from ear to ear, and leave his face free', () => {
	const fit = (paper: Paper, on: (p: XY) => XY, { hair, eyes }: (typeof HEADS)['stand'], ear: XY, name: string) => {
		assert.ok(covers(paper, on(ear), CUP), `${name}: his ear is outside`);
		for (const eye of eyes) assert.ok(!covers(paper, on(eye), CUP, BAND), `${name}: an eye at ${eye} is covered`);
		const [high, over] = [Math.min(...hair.map((spot) => on(spot)[1])), Math.min(...loops(paper, BAND).flat().map(([, y]) => y))];
		assert.ok(high - over > 0.5 && high - over < 9, `${name}: ${(high - over).toFixed(1)} higher than his hair`);
	};
	const [CUP, BAND] = ['#8b5cf6', '#2b2f3a'];
	for (const pose of POSES) {
		const paper = wearing(['phones'], () => drawing(pose));
		fit(paper, (p) => p, HEADS[pose], EAR[pose], pose);
		assert.ok(wide(loops(paper, CUP, BAND).flat()) < wide(HEADS[pose].hair) * 1.6, `${pose}: ${wide(loops(paper, CUP, BAND).flat()).toFixed(1)} wide`);
	}
	for (const name of ['still', 'left', 'in a turn']) {
		const paper = wearing(['phones'], () => own(MOVES[name]));
		fit(paper, onHead(paper), HEADS.stand, EAR.stand, name);
	}
});

test('a hat goes over goggles, and the hood of the parka stays behind his face', () => {
	const paper = wearing(['beanie', 'goggles', 'parka'], () => drawing('stand'));
	const at = (color: string) => paper.shapes.findIndex((s) => s.color === color);
	const [hood, goggles, hat] = [at('#c4772e'), at('#f4f8ff'), at('#3f74e8')];
	assert.ok(hood >= 0 && hood < goggles && goggles < hat, `${[hood, goggles, hat]}`);
	assert.ok(paper.shapes[hood].under < paper.shapes[goggles].under, 'his face is painted between them');
});

// ---------- on his body ----------
/** Points on him in the official pictures: his chest, his upper arms, his forearms, his fists, his thighs, his shins and his feet. */
const SPOTS: Record<(typeof POSES)[number], Record<'chest' | 'upper' | 'fore' | 'fists' | 'thighs' | 'shins' | 'feet', XY[]>> = {
	stand: { chest: [[0, -85], [6, -72]], upper: [[-19, -86], [16, -84]], fore: [[-21, -68], [21, -69]], fists: [[-18, -55], [24.5, -53.5]], thighs: [[-9, -44], [9, -44]], shins: [[-11, -25], [11, -25]], feet: [[-15, -4], [18, -6]] },
	up: { chest: [[0, -88], [4, -74]], upper: [[-19, -97], [19, -98]], fore: [[-21, -113], [21, -113]], fists: [[-12, -128], [12, -131]], thighs: [[-8, -46], [8, -46]], shins: [[-10, -24], [9, -24]], feet: [[-12, -3], [12, -3]] },
};
/** What each of them covers of him. Everything else of the list stays free. */
const OVER_HIM: [ItemId, (keyof (typeof SPOTS)['stand'])[]][] = [
	['tee', ['chest', 'upper']], ['sweater', ['chest', 'upper', 'fore']], ['parka', ['chest', 'upper', 'fore']],
	['hoodie', ['chest', 'upper', 'fore']], ['fleece', ['chest', 'upper', 'fore']], ['jersey', ['chest', 'upper']], ['hoops', ['chest']],
	['pants', ['thighs', 'shins']], ['track', ['thighs', 'shins']], ['shorts', ['thighs']],
];

test('shirts are on his chest and his arms and pants on his legs, in every official drawing', () => {
	for (const [id, covered] of OVER_HIM)
		for (const pose of POSES) {
			const paper = wearing([id], () => drawing(pose));
			for (const [part, spots] of Object.entries(SPOTS[pose]))
				for (const spot of spots) assert.equal(covers(paper, spot, CLOTH[id]!), covered.includes(part as 'chest'), `${id}, ${pose}: ${part} at ${spot}`);
		}
});

test('they go with our own Lofi, however he moves', () => {
	for (const [name, figure] of Object.entries(MOVES)) {
		// his elbows, his shoulders and his fists, from the drawing itself
		const spots: Record<string, XY[]> = {};
		own({ ...figure, held: (_, at) => Object.assign(spots, { upper: [0, 1].map((i) => at(i as 0, [-19, -86])), fore: [0, 1].map((i) => at(i as 0, [-21, -68])), fists: [0, 1].map((i) => at(i as 0, [-18.6, -55])) }) });
		for (const [id, covered] of OVER_HIM.filter(([, parts]) => parts.includes('chest'))) {
			const paper = wearing([id], () => own(figure));
			// low down, his arms are in front of his chest
			for (const [part, list] of Object.entries(spots)) for (const spot of list) if (covered.includes(part as 'upper') || !name.includes('low')) assert.equal(covers(paper, spot, CLOTH[id]!), covered.includes(part as 'upper'), `${id}, ${name}: ${part} at ${spot.map((v) => v.toFixed(1))}`);
		}
		for (const id of ['pants', 'track'] as const) {
			const paper = wearing([id], () => own(figure));
			for (const { hip, knee, toe } of figure.joints.legs) {
				const thigh: XY = [(hip[0] + knee[0]) / 2, (hip[1] + knee[1]) / 2];
				assert.ok(covers(paper, thigh, CLOTH[id]!) && covers(paper, [knee[0], knee[1]], CLOTH[id]!), `${id}, ${name}`);
				assert.ok(!covers(paper, [toe[0], toe[1] - 2], CLOTH[id]!), `${id}, ${name}: they end above his feet`);
			}
		}
	}
});

test('his head is over all his clothes, and is painted once more only when there is a need', () => {
	for (const pose of POSES) {
		const paper = wearing(['parka', 'pants', 'boots'], () => drawing(pose));
		const times = paper.stamps.flatMap(([from], i) => (from === LINES[pose].ink ? [i] : []));
		assert.equal(times.length, 2, `${pose}: he is painted once more`);
		const last = Math.max(...paper.shapes.filter(({ color }) => color === CLOTH.parka || color === CLOTH.pants).map((s) => s.under));
		assert.ok(last <= times[1], `${pose}: after his clothes`);
		assert.equal(wearing(['cap'], () => drawing(pose)).stamps.filter(([from]) => from === LINES[pose].ink).length, 1, `${pose}: only when there is a need`);
	}
});

/** Where the strap of a slide lies on each of his feet, and where his toes are. */
const STEPS: Record<(typeof POSES)[number], [strap: XY, toes: XY[]][]> = {
	stand: [[[-15.6, -5.8], [[-21.5, -0.2], [-15, 0.2], [-12, 0.2]]], [[15, -7.2], [[19.4, -3.4], [22, -4.6], [24, -6]]]],
	up: [[[-13.4, -2], [[-21.4, -1], [-19, -0.6]]], [[12.7, -2.2], [[18.6, -1.2], [21.6, -1.2]]]],
};
/** What of his bare feet is under these colors, from 0 to 1. */
function feetUnder(paper: Paper, pose: (typeof POSES)[number], ...colors: string[]) {
	const feet = corners(LINES[pose].skin).filter((loop) => SPOTS[pose].feet.some((foot) => within(loop as XY[], foot)));
	return feet.map((loop) => loop.filter((spot) => covers(paper, spot as XY, ...colors)).length / loop.length);
}

test('his toes look out of his slides, which go over the middle of his feet', () => {
	const [SOLE, STRAP] = ['#24345e', '#f4f8ff'];
	for (const pose of POSES) {
		const paper = wearing(['slides'], () => drawing(pose));
		for (const [strap, toes] of STEPS[pose]) {
			assert.ok(covers(paper, strap, STRAP), `${pose}: no strap at ${strap}`);
			for (const toe of toes) assert.ok(!covers(paper, toe, STRAP), `${pose}: the strap is over his toe at ${toe}`);
		}
		assert.ok(paper.pens.filter(({ color }) => color === SOLE).length >= 2, `${pose}: a sole under both`);
	}
	for (const [name, figure] of Object.entries(MOVES)) {
		const paper = wearing(['slides'], () => own(figure));
		for (const { foot, toe } of figure.joints.legs) assert.ok(covers(paper, [(foot[0] + toe[0]) / 2, (foot[1] + toe[1]) / 2], STRAP), `${name}: his foot at ${toe}`);
	}
});

test('his sneakers cover both feet, and end lower than his boots', () => {
	const [CORAL, WHITE, LEATHER] = ['#ff7a59', '#f4f8ff', '#8a5a2b'];
	const top = (paper: Paper, color: string) => Math.min(...loops(paper, color).flat().map(([, y]) => y));
	for (const pose of POSES) {
		const paper = wearing(['sneakers'], () => drawing(pose));
		assert.deepEqual(feetUnder(paper, pose, CORAL, WHITE), [1, 1], pose);
		const lower = top(paper, CORAL) - top(wearing(['boots'], () => drawing(pose)), LEATHER);
		assert.ok(lower > 3, `${pose}: ${lower.toFixed(1)} lower`);
	}
	for (const [name, figure] of Object.entries(MOVES)) {
		const paper = wearing(['sneakers'], () => own(figure));
		for (const { toe } of figure.joints.legs) assert.ok(covers(paper, [toe[0], toe[1] - 2], CORAL, WHITE), `${name}: his foot at ${toe}`);
	}
});

test('a mitten goes round his whole fist, over the lines between his fingers', () => {
	const [WOOL, CUFF] = ['#3f74e8', '#f4f8ff'];
	for (const pose of POSES) {
		const paper = wearing(['mittens'], () => drawing(pose));
		const hands = corners(LINES[pose].skin).filter((loop) => SPOTS[pose].fists.some((fist) => within(loop as XY[], fist)));
		assert.equal(hands.length, 2, pose);
		for (const spot of hands.flat() as XY[]) assert.ok(covers(paper, spot, WOOL, CUFF), `${pose}: his hand shows at ${spot.map((v) => v.toFixed(1))}`);
	}
	for (const [name, figure] of Object.entries(MOVES)) {
		// for each arm his fist, which is as blue as the wool, and the mitten over it
		const paper = wearing(['mittens'], () => own(figure));
		const wool = paper.shapes.filter(({ color }) => color === WOOL);
		assert.equal(wool.length, 4, name);
		for (const i of [0, 2]) {
			assert.equal(wool[i + 1].loops.length, 1, `${name}: of one piece`);
			const mitten = wool[i + 1].loops[0] as XY[];
			for (const spot of wool[i].loops.flat() as XY[]) assert.ok(within(mitten, spot) || covers(paper, spot, CUFF), `${name}: his hand shows at ${spot.map((v) => v.toFixed(1))}`);
		}
	}
});

test('his gloves are on both hands and his boots on both feet, whole', () => {
	for (const pose of POSES) {
		const gloves = wearing(['gloves'], () => drawing(pose));
		for (const [x, y] of SPOTS[pose].fists) assert.ok(gloves.lines.some(([from]) => from !== LINES[pose].skin && inside(from, x, y) && corners(from).every((loop) => corners(LINES[pose].skin).some((own) => String(own) === String(loop)))), `${pose}: the hand at ${x}, ${y}`);
		const boots = wearing(['boots'], () => drawing(pose));
		const feet = corners(LINES[pose].skin).filter((loop) => SPOTS[pose].feet.some((foot) => within(loop as XY[], foot)));
		assert.equal(feet.length, 2, pose);
		for (const spot of feet.flat()) assert.ok(covers(boots, spot as XY, '#8a5a2b'), `${pose}: his foot shows at ${spot}`);
	}
	for (const [name, figure] of Object.entries(MOVES)) {
		const paper = wearing(['gloves', 'boots'], () => own(figure));
		assert.equal(paper.shapes.filter(({ color }) => color === '#e2483d').length, 2, `${name}: both hands are red`);
		for (const { toe } of figure.joints.legs) assert.ok(covers(paper, [toe[0], toe[1] - 2], '#8a5a2b'), `${name}: his foot at ${toe}`);
	}
});

test('a shirt goes into his overalls, and a jacket over them', () => {
	const at = (paper: Paper, color: string) => paper.shapes.findIndex((s) => s.color === color);
	for (const [name, look] of [['stand', () => drawing('stand')], ['our own', () => own(MOVES.still)]] as const) {
		const tee = wearing(['tee', 'overalls'], look);
		for (const id of ['tee', 'sweater', 'hoodie', 'jersey', 'hoops'] as const) {
			const paper = wearing([id, 'overalls'], look);
			assert.ok(at(paper, CLOTH[id]!) >= 0 && at(paper, CLOTH[id]!) < at(paper, CLOTH.overalls!), `${name}: ${id}`);
		}
		for (const id of ['parka', 'fleece'] as const) {
			const paper = wearing([id, 'overalls'], look);
			assert.ok(at(paper, CLOTH.overalls!) >= 0 && at(paper, CLOTH.overalls!) < at(paper, CLOTH[id]!), `${name}: ${id}`);
		}
		// the drop on his shirt would look out from under the bib
		const drops = (paper: Paper) => paper.lines.filter(([from]) => from === DROPLET_D).length;
		assert.equal(drops(wearing(['tee'], look)), 1, name);
		assert.equal(drops(tee), 0, `${name}: no drop under a bib`);
		// it ends inside the pants, or its wider hem would look out beside them
		for (const id of ['tee', 'sweater', 'hoodie', 'jersey', 'hoops'] as const) {
			const paper = wearing([id, 'overalls'], look);
			const [shirt, pants] = [loops(paper, CLOTH[id]!)[0], loops(paper, CLOTH.overalls!).filter((loop) => wide(loop, 1) > 30)[0]];
			const deep = Math.max(...shirt.map(([, y]) => y)) - Math.min(...pants.map(([, y]) => y));
			assert.ok(deep > 0.5 && deep < 5, `${name}: the ${id} goes ${deep.toFixed(1)} into them`);
		}
	}
});

test('the shade of his pants never folds over itself, and his overalls have a pocket on each side', () => {
	for (const pose of POSES) {
		const shade = loops(wearing(['pants'], () => drawing(pose)), '#754919');
		assert.ok(shade.length >= 2 && !shade.some(folded), `${pose}: ${shade.map(folded)}`);
		// the bib has two lines of its own
		const seams = wearing(['overalls'], () => drawing(pose)).pens.filter(({ color }) => color === '#c3d7f2').flatMap((pen) => pen.loops);
		assert.equal(seams.length - 2, 2, pose);
	}
});

test('when his knees come forward, they come out of his shorts', () => {
	for (const name of ['low on speed ice', 'down after a crash']) {
		const figure = MOVES[name];
		const paper = wearing(['shorts'], () => own(figure));
		const cloth = loops(paper, CLOTH.shorts!), fur = loops(paper, PAINT.fur);
		for (const { knee } of figure.joints.legs) {
			const high = (list: XY[][]) => Math.min(...list.flatMap((loop) => loop.filter(([x]) => Math.abs(x - knee[0]) < 3)).map(([, y]) => y));
			// his knee is painted under the cloth and once more over it, so the last one counts
			const [round, bare] = [cloth, fur].map((list) => high([list.filter((loop) => within(loop, [knee[0], knee[1] + 3]) && wide(loop) < 26).at(-1)!]));
			assert.ok(round < bare - 2, `${name}: cloth from ${round.toFixed(1)}, his knee from ${bare.toFixed(1)}`);
		}
	}
});

test('his medal hangs from under his beard, over what is on his chest, and the drop on his shirt is whole below it', () => {
	const looks: [string, () => Paper, string][] = [...POSES.map((pose): [string, () => Paper, string] => [pose, () => drawing(pose), LINES[pose].ink]), ...Object.entries(MOVES).map(([name, figure]): [string, () => Paper, string] => [name, () => own(figure), PARTS.head.ink])];
	for (const [name, look, head] of looks) {
		const paper = wearing(['tee', 'cape', 'medal'], look);
		const at = (color: string) => paper.shapes.findLastIndex((s) => s.color === color);
		const [shirt, disc] = [at(CLOTH.tee!), at('#ffcf4a')];
		assert.ok(shirt >= 0 && shirt < disc, `${name}: over his shirt`);
		assert.ok(paper.shapes[disc].under <= paper.stamps.findLastIndex(([from]) => from === head), `${name}: his beard is in front of its ribbon`);
		const drop = clear(paper);
		// bowed down on speed ice he has no room for it
		assert.equal(!drop, name === 'low on speed ice', `${name}: a drop on his shirt`);
		if (drop) assert.ok(drop.gap > 0.4 && covers(paper, drop.low, CLOTH.tee!), `${name}: ${drop.gap.toFixed(1)} between them`);
	}
});

test('what is written on his hoodie and his jersey reads the right way, whichever way he looks', () => {
	// the L goes down first and then to the right, and the 3 is open on its left side
	const line = (id: ItemId, side: number) => {
		const paper = new Paper();
		wearing([id], () => drawLofi(paper.getContext() as CanvasRenderingContext2D, 0, 0, 1, { side, shadow: false }));
		return paper.pens.filter(({ color }) => color === '#f4f8ff').flatMap(({ loops: all }) => all as XY[][]);
	};
	for (const side of [1, -1]) {
		const [L] = line('hoodie', side).filter((loop) => loop.length === 3);
		assert.ok(L && L[2][0] > L[1][0] + 1 && Math.abs(L[0][0] - L[1][0]) < 0.5, `the L at ${side}: ${L}`);
		const three = line('hoops', side).filter((loop) => wide(loop) < 9 && wide(loop, 1) > 8).at(-1)!;
		const [first, right] = [three[0][0], Math.max(...three.map(([x]) => x))];
		assert.ok(three.at(-1)![0] < right - 2 && first < right - 2, `the 3 at ${side}`);
	}
});

test('the drop on his shirt is whole, under the button of his cape and under the strap of his backpack', () => {
	const looks: [string, () => Paper][] = [...POSES.map((pose): [string, () => Paper] => [pose, () => drawing(pose)]), ...Object.entries(MOVES).map(([name, figure]): [string, () => Paper] => [name, () => own(figure)])];
	for (const [name, look] of looks) for (const back of ['cape', 'pack'] as const) {
		const paper = wearing(['tee', back], look);
		const { gap, low } = clear(paper)!;
		assert.ok(gap > 1 && covers(paper, low, CLOTH.tee!), `${name}, ${back}: ${gap.toFixed(1)} between them`);
	}
});

test('what is on his shirt is whole or not there: neither his belt bag nor the swim ring cuts it off, nor what hangs over his chest', () => {
	const looks: [string, () => Paper][] = [...POSES.map((pose): [string, () => Paper] => [pose, () => drawing(pose)]), ...Object.entries(MOVES).map(([name, figure]): [string, () => Paper] => [name, () => own(figure)]), ['the big one', big]];
	const cut: string[] = [];
	for (const [name, look] of looks) for (const shirt of ['tee', 'hoodie', 'hoops'] as const) for (const hips of ['bag', 'ring'] as const) for (const more of [[], ['medal'], ['cape'], ['pack'], ['medal', 'pack']] as ItemId[][]) {
		const paper = wearing([shirt, hips, ...more], look), what = `${name}: ${[shirt, hips, ...more].join(', ')}`;
		const print = printed(paper, shirt);
		// bowed down on speed ice the strings of his hood leave no room for it over the bag
		if (!print.length && !more.length && name !== 'low on speed ice') cut.push(`${what}: nothing on it`);
		const over = [...(hips === 'bag' ? loops(paper, '#1fb5a8') : [halves(paper)[1].white]), ...(more.includes('medal') ? loops(paper, '#ffcf4a') : [])];
		const hidden = print.filter((spot) => over.some((loop) => within(loop, spot))).length;
		if (hidden) cut.push(`${what}: ${Math.round((hidden / print.length) * 100)}% hidden`);
	}
	assert.deepEqual(cut, []);
});

test('his name is on the chest of his hoodie or on its pocket, never across the edge between them', () => {
	const looks: [string, () => Paper][] = [...POSES.map((pose): [string, () => Paper] => [pose, () => drawing(pose)]), ...Object.entries(MOVES).map(([name, figure]): [string, () => Paper] => [name, () => own(figure)]), ['the big one', big]];
	const across: string[] = [];
	for (const [name, look] of looks) for (const more of [[], ['medal'], ['cape'], ['pack'], ['ring'], ['bag', 'medal']] as ItemId[][]) {
		const paper = wearing(['hoodie', ...more], look), print = printed(paper, 'hoodie');
		const [trunk, pocket] = loops(paper, CLOTH.hoodie!);
		// without a pocket the next thing in its color is a sleeve
		if (!pocket.every((spot) => within(trunk, spot))) continue;
		const on = print.filter((spot) => within(pocket, spot)).length;
		if (on && on < print.length) across.push(`${name}, ${more.join(' and ') || 'nothing else'}: ${on} of ${print.length} on the pocket`);
	}
	assert.deepEqual(across, []);
});

test('sitting in the snow after a crash, his knees do not cut off what is on his shirt', () => {
	const cut: string[] = [];
	for (const shirt of ['tee', 'hoodie', 'hoops'] as const) for (const more of [[], ['medal'], ['pack'], ['bag', 'medal']] as ItemId[][]) for (const legs of [[], ['pants'], ['shorts']] as ItemId[][]) {
		const paper = wearing([shirt, ...more, ...legs], () => own(MOVES['down after a crash']));
		const print = printed(paper, shirt);
		const later = paper.shapes.slice(paper.shapes.findIndex(({ color }) => color === CLOTH[shirt]) + 1).filter(({ color }) => [PAINT.fur, CLOTH.pants, CLOTH.shorts].includes(color as string));
		const hidden = print.filter((spot) => later.some(({ loops: all }) => (all as XY[][]).some((loop) => within(loop, spot)))).length;
		if (hidden) cut.push(`${[shirt, ...more, ...legs].join(', ')}: ${hidden} of ${print.length}`);
	}
	assert.deepEqual(cut, []);
});

test('a scarf goes over the cape, whose collar and button do not look out from under it', () => {
	for (const pose of POSES) {
		const [alone, both] = [wearing(['cape'], () => drawing(pose)), wearing(['cape', 'scarf'], () => drawing(pose))];
		assert.deepEqual([alone, both].map((paper) => paper.shapes.filter(({ color }) => color === '#2b66e0').length), [2, 1], pose);
		assert.deepEqual([alone, both].map((paper) => paper.colors.includes('#ffcf5c')), [true, false], pose);
	}
});

// ---------- behind him and round his hips ----------
test('however low he goes, his cape ends above the snow', () => {
	for (const [name, figure] of Object.entries(MOVES)) {
		if (name.includes('hanging')) continue;
		const paper = wearing(['cape'], () => own(figure));
		const hem = Math.max(...loops(paper, '#2b66e0').flat().map(([, y]) => y));
		assert.ok(hem < 0, `${name}: ${hem.toFixed(1)}`);
	}
});

/** Where his legs part, and his sides at the height of the ring: read from the official pictures. */
const HIPS: Record<(typeof POSES)[number], { fork: XY; sides: [left: XY, right: XY] }> = {
	stand: { fork: [0.4, -49.6], sides: [[-14, -54.3], [13.8, -54.3]] },
	up: { fork: [0.2, -53], sides: [[-15.2, -57.8], [14.9, -57.8]] },
};

test('the swim ring goes round his hips in every official drawing, and is no bigger than it has to be', () => {
	for (const pose of POSES) {
		const paper = wearing(['ring'], () => drawing(pose)), [back, front] = halves(paper), { fork, sides } = HIPS[pose];
		const whole = Object.keys(LINES[pose]).length;
		assert.deepEqual([back.under, front.under], [0, whole], `${pose}: one half behind him, one half in front`);
		// just in front of where the two halves meet, the hole is as wide as he is
		for (const [i, [side, y]] of sides.entries()) {
			const way = i ? 1 : -1;
			let x = (sides[0][0] + sides[1][0]) / 2;
			while (!within(front.white, [x, y]) && Math.abs(x) < 60) x += way * 0.1;
			const room = (x - side) * way;
			assert.ok(room > -0.6 && room < 2.5, `${pose}: ${room.toFixed(1)} between his ${i ? 'right' : 'left'} side and the ring`);
		}
		assert.ok(wide(front.white) < (sides[1][0] - sides[0][0]) * 1.8, `${pose}: ${wide(front.white).toFixed(1)} wide`);
		assert.ok(within(front.white, fork), `${pose}: it covers where his legs part`);
	}
});

test('his belt bag is on his hips, with its belt right round them', () => {
	const [BAG, BELT] = ['#1fb5a8', '#24345e'];
	for (const pose of POSES) {
		const paper = wearing(['bag'], () => drawing(pose)), { sides } = HIPS[pose];
		const [bag, belt] = [loops(paper, BAG)[0], loops(paper, BELT)[0]];
		assert.ok(wide(bag) > 9 && wide(bag) < 20, `${pose}: ${wide(bag).toFixed(1)} wide`);
		const middle = (Math.max(...bag.map(([x]) => x)) + Math.min(...bag.map(([x]) => x))) / 2;
		assert.ok(Math.abs(middle - (sides[0][0] + sides[1][0]) / 2) < 5, `${pose}: in front of him`);
		for (const [i, [x]] of sides.entries()) {
			const end = (i ? Math.max : Math.min)(...belt.map(([px]) => px));
			assert.ok(Math.abs(end - x) < 1.6, `${pose}: the belt ends at ${end.toFixed(1)}, his side is at ${x}`);
		}
	}
});

test('his arms hang over the swim ring', () => {
	const [arms, hips]: XY[][] = [[[-18, -56], [-20, -63], [24, -54], [19, -61]], [[0, -56], [-12, -56], [12, -58], [0, -45], [-16, -48], [17, -50]]];
	for (const [x, y] of arms) {
		assert.ok(inside(OVER.stand!, x, y), `${x}, ${y} is in front`);
		assert.notEqual(seen(Object.entries(LINES.stand as Lines) as [string, string][], x, y), 'nothing', `${x}, ${y} is him`);
	}
	for (const [x, y] of hips) assert.ok(!inside(OVER.stand!, x, y), `${x}, ${y} is not`);
	const paper = wearing(['ring'], () => drawing('stand')), [, front] = halves(paper);
	const [line, rule, before] = paper.clips.at(-1)!;
	assert.ok(line.endsWith(OVER.stand!) && rule === 'evenodd', 'the front half keeps free what is nearer');
	assert.equal(before, front.at - 1, 'and only the front half does');
	assert.equal(wearing([], () => drawing('stand')).clips.length, 0, 'nothing is cut out when he wears none');
});

test('on our own Lofi the swim ring is under his arms and goes with his hips', () => {
	for (const name of ['still', 'in a turn', 'hanging in a dive']) {
		const figure = MOVES[name];
		const paper = wearing(['ring'], () => own(figure)), [back, front] = halves(paper);
		const inks = paper.shapes.flatMap(({ color }, i) => (color === PAINT.ink ? [i] : []));
		const [body, left, right] = inks;
		assert.ok(back.at < body && body < front.at && front.at < left && left < right, `${name}: ${[back.at, body, front.at, left, right]}`);
		// it is as wide as his hips, right round them, and turned the way they are
		const [a, b] = figure.joints.legs.map((l) => l.hip);
		const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
		const across = front.white.map(([x, y]) => (x - (a[0] + b[0]) / 2) * Math.cos(turn) + (y - (a[1] + b[1]) / 2) * Math.sin(turn));
		assert.ok(Math.abs(Math.max(...across) + Math.min(...across)) < 0.2, `${name}: in the middle of his hips`);
		assert.ok(wide(front.white) < 50, `${name}: ${wide(front.white).toFixed(1)} wide`);
	}
});

// ---------- in the menu ----------
test('a picture of each thing alone fills its little square, and nothing of it is cut off', () => {
	for (const { id } of ITEMS) {
		const paper = new Paper();
		drawItem(paper.getContext() as CanvasRenderingContext2D, id, 72);
		assert.ok(paper.shapes.length, `${id}: a picture`);
		const reach = paper.reach(), [left, right, top, bottom] = reach;
		const all = `${id}: ${reach.map((v) => v.toFixed(1))}`;
		assert.ok(left >= 0 && right <= 72 && top >= 0 && bottom <= 72, all);
		assert.ok(Math.max(right - left, bottom - top) > 64, all);
		assert.ok(Math.abs(left + right - 72) < 5 && Math.abs(top + bottom - 72) < 5, `${all}: in the middle`);
		assert.ok(!paper.stamps.some(([from]) => from === PARTS.head.ink || from === LINES.stand.ink), `${id}: without him`);
	}
});

test('the pictures are all of one size, and so are their outlines, whether it is a crown or a parka', () => {
	const area = (loops: XY[][]) => wide(loops.flat()) * wide(loops.flat(), 1);
	for (const { id } of ITEMS) {
		// their frames are thinner than an outline
		if (id === 'shades') continue;
		const paper = new Paper();
		drawItem(paper.getContext() as CanvasRenderingContext2D, id, 100);
		const [{ width, loops, under }] = paper.pens.filter(({ color }) => color === COLORS.outline).sort((a, b) => area(b.loops as XY[][]) - area(a.loops as XY[][]));
		// the cloth painted over its own outline hides the half of it that is inside
		const hidden = JSON.stringify(paper.shapes[under]?.loops) === JSON.stringify(loops);
		const seen = hidden ? width / 2 : width;
		assert.ok(seen > 1.7 && seen < 2.9, `${id}: ${seen.toFixed(2)}`);
	}
});
