/** Pictures of what Lofi can wear, with nobody in it: for the menu, and for the item in the player's collection. */
import { evenly, SELF, shoeAt, type Body, type Side, type XY } from './body';
import { BLUE, cloth, corners, draw, fill, KNIT, NAVY, oval, WHITE, withPen, type C } from './cloth';
import { dress, dressArm, drawPack, drawPouch, PACK, WOOL } from './clothes';
import { BEANIE } from './headwear';
import { CORAL, DENIM, PANTS } from './legwear';
import { ITEMS, type ItemId } from './outfit';
import { drawNumber, GREEN, HOODIE_BLUE, ICE, TEE } from './shirts';
import { drawDrop } from './sui-coin';
import type { Wearer } from './wearer';

/** His shape for these pictures: his arms a little up, so sleeves do not hide the sides of a shirt, a neck as narrow as a collar, and shorter legs. */
const SHAPE: Body = (() => {
	const mirror = (edge: readonly XY[]) => edge.map(([x, y]): XY => [-x, y]);
	const side = evenly([[-7.6, -101], [-12, -97.6, 0.07], [-11, -91], [-10.8, -85], [-12.6, -78], [-13.4, -70], [-12.9, -62], [-13.8, -56], [-14.4, -50]]);
	const up = (edge: readonly XY[]) =>
		edge.map(([x, y], i): XY => {
			const a = 0.34 * Math.min(1, (i / (edge.length - 1)) * 3);
			const [dx, dy] = [x + 12, y + 92];
			return [-12 + dx * Math.cos(a) - dy * Math.sin(a), -92 + dx * Math.sin(a) + dy * Math.cos(a)];
		});
	// a sleeve begins at the collar
	const [out, inner] = [[[-9, -100], ...up(SELF.arms[0].dark).slice(1)] as XY[], [[-5.4, -95.4], ...up(SELF.arms[0].light).slice(1)] as XY[]];
	const short = (edge: readonly XY[]) => edge.map(([x, y]): XY => [x, -62 + (y + 62) * 0.8]);
	const leg = { dark: short(SELF.legs[0].dark), light: short(SELF.legs[0].light) };
	// boots stand closer together than his feet
	const [left, right] = SELF.shoes;
	return {
		...SELF,
		trunk: { dark: side, light: mirror(side) },
		arms: [{ dark: out, light: inner }, { dark: mirror(inner), light: mirror(out) }],
		legs: [leg, { dark: mirror(leg.light), light: mirror(leg.dark) }],
		shoes: [shoeAt(left, ([x, y]) => [x + 4.4, y]), shoeAt(right, ([x, y]) => [x - 4.4, y])],
		fit: { head: [0, -104, 0, 0.62], brow: [0, 0, 0, 1], eyes: [0, 0, 0, 1], ear: [-9, 2.4, 0, 1], neck: [0, -76, 0, 1], back: [0, -80, 0, 1], hips: [0, 0, 0, 1] },
	};
})();
const EMPTY: Wearer = { body: SHAPE, line: 1, empty: true };

/** The inside of a collar or of a waist: its back shows over its front. */
const hole = (y: number, rx: number, ry: number, color: string) => (c: C) => cloth(c, 1, color, () => oval(c, 0, y, rx, ry));
/** Goggles and sunglasses are drawn from the side he turns to us, so their other end is this one in a mirror. */
const otherEnd = (id: ItemId, from: number, by = 0) => (c: C) => {
	c.save();
	c.beginPath();
	corners(c, [[from, -9], [16, -9], [16, 9], [from, 9]]);
	c.clip();
	c.translate(by, 0);
	c.scale(-1, 1);
	alone(c, id);
	c.restore();
};
/** The opening of the scarf, over the part that goes round the back of his neck. */
const drawOpening = (c: C) => {
	cloth(c, 1, WOOL[0], () => oval(c, 0.5, -82.6, 17, 9.4), () => {
		fill(c, WOOL[1], () => oval(c, 0.5, -80, 17, 9.4));
		draw(c, WHITE, 2.6, () => {
			corners(c, [[-9, -94], [-6.6, -87]]);
			corners(c, [[10, -94], [7.6, -87]]);
		});
	});
	cloth(c, 1, '#7c201d', () => oval(c, 0.5, -81.4, 12, 5.6));
};

/** The straps of the overalls, down their back. */
function drawBackStraps(c: C) {
	hole(-62, 12.9, 2.3, DENIM[1])(c);
	const straps = () => {
		for (const m of [-1, 1]) corners(c, [[m * 7.4, -100.4], [m * 3.4, -62]]);
	};
	draw(c, '#10141f', 5, straps);
	draw(c, DENIM[1], 3, straps);
}

/** One of a pair of gloves, its fingers up. */
function drawGlove(c: C) {
	cloth(c, 1, WOOL[0], () => {
		c.moveTo(-6.4, 7);
		c.bezierCurveTo(-7.2, 3, -7.6, 0, -7.4, -4);
		c.lineTo(-7.7, -12.4);
		c.quadraticCurveTo(-7.6, -15, -5.6, -15);
		c.quadraticCurveTo(-3.7, -15, -3.6, -12.4);
		c.lineTo(-3.5, -14.6);
		c.quadraticCurveTo(-3.4, -17.2, -1.5, -17.2);
		c.quadraticCurveTo(0.5, -17.2, 0.5, -14.6);
		c.lineTo(0.7, -13.6);
		c.quadraticCurveTo(0.9, -16, 2.7, -16);
		c.quadraticCurveTo(4.5, -16, 4.5, -13.4);
		c.lineTo(4.8, -10.6);
		c.quadraticCurveTo(5.2, -12.6, 6.9, -12.4);
		c.quadraticCurveTo(8.5, -12.1, 8.3, -10);
		c.lineTo(7.4, -1);
		c.bezierCurveTo(7.2, 3, 6.8, 5, 6.4, 7);
		c.closePath();
		// his thumb
		c.moveTo(-5.4, 5);
		c.bezierCurveTo(-9.4, 2, -12.4, -1.4, -13.2, -4.6);
		c.quadraticCurveTo(-13.4, -7.4, -11.2, -7.3);
		c.quadraticCurveTo(-9.6, -7, -8.6, -4.6);
		c.lineTo(-5.4, -1.4);
		c.closePath();
	}, () => {
		fill(c, WOOL[1], () => {
			corners(c, [[-15, 8], [-15, -4], [-9.6, 1.6], [-5, 2.6], [-3.6, 8]]);
			c.closePath();
		});
		draw(c, '#10141f', 1, () => {
			corners(c, [[-3.6, -5.4], [-3.6, -12.6]]);
			corners(c, [[0.6, -5.2], [0.6, -13.8]]);
			corners(c, [[4.6, -4.4], [4.7, -10.8]]);
		});
	});
	cloth(c, 1, WHITE, () => {
		c.moveTo(-7.6, 5.8);
		c.quadraticCurveTo(0, 7.6, 7.6, 5.8);
		c.lineTo(8.2, 13);
		c.quadraticCurveTo(0, 15.4, -8.2, 13);
		c.closePath();
	}, () => draw(c, KNIT, 1, () => {
		for (const x of [-4.8, -1.6, 1.6, 4.8]) corners(c, [[x, 8.6], [x * 1.06, 13]]);
	}));
}
/** The backpack from behind: a pocket, a white Sui drop, and the straps at its sides. */
function drawPackAlone(c: C) {
	const straps = () => {
		for (const m of [-1, 1]) {
			c.moveTo(m * 11, -79);
			c.bezierCurveTo(m * 23, -75, m * 23.4, -60, m * 14, -53);
		}
	};
	draw(c, '#10141f', 5.4, straps);
	draw(c, PACK[0], 3.4, straps);
	drawPack(c);
	cloth(c, 0.9, '#3b445c', () => {
		c.moveTo(-10.6, -62.4);
		c.lineTo(10.6, -62.4);
		c.lineTo(10, -54.4);
		c.quadraticCurveTo(9.8, -52.6, 8, -52.6);
		c.lineTo(-8, -52.6);
		c.quadraticCurveTo(-9.8, -52.6, -10, -54.4);
		c.closePath();
	}, () => draw(c, '#10141f', 1, () => corners(c, [[-12, -59.6], [12, -59.6]])));
	draw(c, '#ffcf5c', 1.4, () => corners(c, [[3, -59.6], [3, -57.4]]));
	drawDrop(c, 0, -71.2, 12.4);
}

/** The hood of the hoodie, up, with nobody in it. */
function drawHoodUp(c: C) {
	cloth(c, 1.3, HOODIE_BLUE[0], () => {
		c.moveTo(-12.4, -95);
		c.bezierCurveTo(-16, -107, -10.8, -119, 0, -119.4);
		c.bezierCurveTo(10.8, -119, 16, -107, 12.4, -95);
		c.quadraticCurveTo(0, -86.6, -12.4, -95);
		c.closePath();
	}, () => fill(c, HOODIE_BLUE[1], () => {
		c.moveTo(-18, -88);
		c.lineTo(-18, -122);
		c.lineTo(-3, -122);
		c.bezierCurveTo(-11, -116, -11.6, -102, -7.4, -88);
		c.closePath();
	}));
	cloth(c, 1, '#33415a', () => oval(c, 0.6, -105.4, 7.6, 8.8));
	const strings = () => (corners(c, [[-3.6, -96], [-3.9, -88]]), corners(c, [[4.6, -96], [4.9, -87]]));
	draw(c, '#10141f', 3, strings);
	draw(c, WHITE, 1.5, strings);
}
/** The collar of the fleece jacket, zipped up. */
function drawFleeceNeck(c: C) {
	hole(-107, 7.9, 2.2, NAVY[1])(c);
	cloth(c, 1.3, NAVY[0], () => {
		c.moveTo(-8, -107.4);
		c.quadraticCurveTo(0, -103, 8, -107.4);
		c.lineTo(10.2, -98);
		c.quadraticCurveTo(0, -91, -10.2, -98);
		c.closePath();
	}, () => fill(c, NAVY[1], () => (corners(c, [[-12, -110], [-4.6, -110], [-5.6, -90], [-12, -90]]), c.closePath())));
	const zip = () => corners(c, [[0, -105], [0, -93]]);
	draw(c, '#10141f', 2.6, zip);
	draw(c, WHITE, 0.9, zip);
}
/** The collar of the soccer jersey, round its opening. */
const drawJerseyNeck = (c: C) =>
	cloth(c, 1, BLUE[0], () => {
		c.moveTo(-7.8, -101.6);
		c.quadraticCurveTo(0, -96, 7.8, -101.6);
		c.lineTo(10.4, -99.4);
		c.quadraticCurveTo(0, -91, -10.4, -99.4);
		c.closePath();
	});

/** The basketball jersey flat, with room for arms. */
function drawTank(c: C) {
	hole(-101.4, 7.4, 2.4, BLUE[1])(c);
	const half = (m: number) => {
		// down from his shoulder, round his arm, and along his side
		c.bezierCurveTo(m * 9, -95, m * 9.4, -88.4, m * 14.4, -86);
		c.bezierCurveTo(m * 13.2, -76, m * 13, -66, m * 15, -55);
	};
	const line = () => {
		c.moveTo(0, -53);
		c.quadraticCurveTo(-8, -53.2, -15, -55);
		c.bezierCurveTo(-13, -66, -13.2, -76, -14.4, -86);
		c.bezierCurveTo(-9.4, -88.4, -9, -95, -10.6, -102.6);
		c.lineTo(-6.6, -103.2);
		c.bezierCurveTo(-5.6, -93.6, 5.6, -93.6, 6.6, -103.2);
		c.lineTo(10.6, -102.6);
		half(1);
		c.quadraticCurveTo(8, -53.2, 0, -53);
		c.closePath();
	};
	cloth(c, 1, BLUE[0], line, () => {
		fill(c, BLUE[1], () => {
			c.moveTo(-20, -106);
			c.lineTo(-7.6, -106);
			c.bezierCurveTo(-8.6, -90, -7.4, -70, -8.4, -50);
			c.lineTo(-20, -50);
			c.closePath();
		});
		const edges = () => {
			for (const m of [-1, 1]) {
				c.moveTo(m * 10.6, -103);
				c.bezierCurveTo(m * 9, -95, m * 9.4, -88.4, m * 14.8, -85.8);
			}
			c.moveTo(-6.6, -103.6);
			c.bezierCurveTo(-5.6, -93.6, 5.6, -93.6, 6.6, -103.6);
			c.moveTo(-16, -56.4);
			c.quadraticCurveTo(0, -52.6, 16, -56.4);
		};
		draw(c, WHITE, 4.4, edges);
	});
	c.save();
	c.translate(0.4, -73.6);
	c.scale(1.5, 1.5);
	drawNumber(c);
	c.restore();
}

/** One of a pair of mittens, its fingers up. */
function drawMitten(c: C) {
	cloth(c, 1, BEANIE[0], () => {
		c.moveTo(-6.6, 7);
		c.bezierCurveTo(-7.4, 3, -7.9, -2, -7.9, -7);
		c.bezierCurveTo(-7.9, -13.6, -4.6, -17.4, 0.2, -17.4);
		c.bezierCurveTo(5, -17.4, 8.2, -13.6, 8.2, -7);
		c.bezierCurveTo(8.2, -2, 7.4, 3, 6.6, 7);
		c.closePath();
		// his thumb
		c.moveTo(-5.4, 5);
		c.bezierCurveTo(-9.8, 2.6, -13.2, -1.2, -14, -5);
		c.bezierCurveTo(-14.2, -8.6, -10.8, -9.4, -9.2, -6.6);
		c.lineTo(-5.4, -1.4);
		c.closePath();
	}, () => {
		fill(c, BEANIE[1], () => (corners(c, [[-16, 8], [-16, -4], [-9.8, 1.4], [-5.2, 2.4], [-3.6, 8]]), c.closePath()));
		fill(c, BEANIE[1], () => {
			c.moveTo(-9, -20);
			c.lineTo(-1.6, -20);
			c.bezierCurveTo(-6.4, -14, -5.4, -4, -4.6, 1.2);
			c.lineTo(-9, 0);
			c.closePath();
		});
	});
	cloth(c, 1, WHITE, () => {
		c.moveTo(-7.8, 5.6);
		c.quadraticCurveTo(0, 7.6, 7.8, 5.6);
		c.lineTo(8.4, 13);
		c.quadraticCurveTo(0, 15.4, -8.4, 13);
		c.closePath();
	}, () => draw(c, KNIT, 1, () => {
		for (const x of [-4.8, -1.6, 1.6, 4.8]) corners(c, [[x, 8.6], [x * 1.06, 13]]);
	}));
}

/** One of a pair of slides from above, its toes up. */
function drawSlide(c: C) {
	const sole = (by: number) => {
		c.moveTo(-7.8 + by, -7);
		c.bezierCurveTo(-8.4 + by, -16 + by, -4.4, -19.6 + by, 0.4, -19.6 + by);
		c.bezierCurveTo(5.6, -19.6 + by, 9 - by, -15 + by, 8.2 - by, -7);
		c.bezierCurveTo(7.6 - by, -1, 6.6 - by, 5, 6.6 - by, 10);
		c.bezierCurveTo(6.6 - by, 19 - by, -6 + by, 19 - by, -6 + by, 10);
		c.bezierCurveTo(-6 + by, 5, -7.2 + by, -1, -7.8 + by, -7);
		c.closePath();
	};
	cloth(c, 1, NAVY[0], () => sole(0));
	fill(c, '#3b5086', () => sole(2));
	cloth(c, 1, WHITE, () => {
		c.moveTo(-9.6, -8.4);
		c.quadraticCurveTo(0, -14.4, 10, -8.4);
		c.lineTo(8.8, 2.6);
		c.quadraticCurveTo(0, -3, -8.6, 2.6);
		c.closePath();
	}, () => {
		fill(c, KNIT, () => (corners(c, [[-12, -16], [-6, -16], [-5.4, 6], [-12, 6]]), c.closePath()));
		draw(c, BLUE[0], 2.6, () => {
			c.moveTo(-11, -2.6);
			c.quadraticCurveTo(0, -9, 11, -2.6);
		});
	});
}
/** Two of them side by side. The inner sides of the two look at each other. */
const pair = (one: (c: C) => void, apart: number, turn: number) => (c: C) => {
	for (const m of [-1, 1]) {
		c.save();
		c.translate(m * apart, m * 1.2);
		c.scale(-m, 1);
		c.rotate(turn);
		one(c);
		c.restore();
	}
};
/** The belt bag with its belt closed behind it. */
function drawBeltBag(c: C) {
	const belt = () => oval(c, 0, -7, 19, 8.6);
	draw(c, '#10141f', 6, belt);
	draw(c, NAVY[0], 4, belt);
	draw(c, NAVY[1], 4, () => {
		c.moveTo(-17.6, -10.2);
		c.quadraticCurveTo(-10, -15.8, 0, -15.6);
		c.quadraticCurveTo(10, -15.8, 17.6, -10.2);
	});
	c.save();
	c.scale(1.9, 1.9);
	c.translate(0, 1);
	withPen(0.55, () => drawPouch(c, 1));
	c.restore();
}

interface Picture {
	/** the middle of it, and how much of his units fit into the square */
	view: readonly [x: number, y: number, size: number];
	/** what is behind it or at its other end, and never shows while he wears it */
	before?: (c: C) => void;
	after?: (c: C) => void;
	/** drawn like this, when what he wears of it does not show what it is */
	instead?: (c: C) => void;
}
const PICTURES: Record<ItemId, Picture> = {
	goggles: { view: [0, -0.3, 27.6], after: otherEnd('goggles', 6.8) },
	pants: { view: [0, -43.4, 46.6], before: hole(-62, 12.9, 2.3, PANTS[1]) },
	parka: { view: [0, -85.4, 78.6] },
	cap: { view: [3, -4.4, 26.6] },
	tee: { view: [0, -79, 57.6], before: hole(-101, 7.6, 2.2, TEE[1]) },
	crown: { view: [-0.1, -4.7, 23.2] },
	beanie: { view: [0, -6.1, 24] },
	gloves: { view: [0, -1.5, 50.2], instead: pair(drawGlove, 10.4, 0.16) },
	sweater: { view: [0, -78, 77.8], before: hole(-101, 7.6, 2.2, GREEN[1]) },
	cape: { view: [0.5, -43.5, 79] },
	overalls: { view: [0, -63, 88], before: drawBackStraps },
	pack: { view: [0, -68.5, 49.2], instead: drawPackAlone },
	ring: { view: [0, 1.5, 52] },
	shorts: { view: [0, -54, 36.4], before: hole(-62, 12.9, 2.3, CORAL[1]) },
	shades: { view: [0.8, -0.2, 27], after: otherEnd('shades', 9, 1.6) },
	scarf: { view: [0.5, -65, 59], instead: (c) => (drawOpening(c), dress(c, 'front', EMPTY, { neck: 'scarf' })) },
	boots: { view: [0, -8, 47] },
	helmet: { view: [0.2, -1.4, 24.6] },
	furhat: { view: [-0.1, -0.6, 27.6] },
	slides: { view: [0, -0.8, 42], instead: pair(drawSlide, 11, 0.09) },
	track: { view: [0, -43.4, 46.6], before: hole(-62, 12.9, 2.3, NAVY[1]) },
	medal: { view: [0.5, -65.4, 39.6] },
	mittens: { view: [0, -1.5, 50.2], instead: pair(drawMitten, 10.4, 0.16) },
	hoodie: { view: [0, -86.2, 78], after: drawHoodUp },
	phones: { view: [-0.6, -0.4, 26] },
	bag: { view: [0, -4, 46], instead: drawBeltBag },
	fleece: { view: [0, -80.6, 78], after: drawFleeceNeck },
	jersey: { view: [0, -79, 57.6], before: hole(-101, 7.6, 2.2, ICE[1]), after: drawJerseyNeck },
	sneakers: { view: [0, -5.6, 45] },
	hoops: { view: [0, -78, 57], instead: drawTank },
};

/** All of it, step by step, the way he puts it on. */
function alone(c: C, id: ItemId) {
	const on = { [ITEMS.find((item) => item.id === id)!.place]: id };
	dress(c, 'behind', EMPTY, on);
	dress(c, 'body', EMPTY, on);
	dress(c, 'hips', EMPTY, on);
	for (const side of [0, 1] as Side[]) dressArm(c, side, EMPTY, on);
	dress(c, 'hood', EMPTY, on);
	dress(c, 'front', EMPTY, on);
}
/** A thing on its own, filling a square that is `size` wide. */
export function drawItem(c: CanvasRenderingContext2D, id: ItemId, size: number) {
	const { view: [x, y, wide], before, after, instead } = PICTURES[id];
	c.save();
	c.scale(size / wide, size / wide);
	c.translate(wide / 2 - x, wide / 2 - y);
	c.lineJoin = 'round';
	c.lineCap = 'round';
	withPen(wide / 44, () => {
		before?.(c);
		if (instead) instead(c);
		else alone(c, id);
		after?.(c);
	});
	c.restore();
}
