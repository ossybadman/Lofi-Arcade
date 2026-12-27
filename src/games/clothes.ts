/**
 * Lofi's clothes, and how he is dressed in them. What lies close to him is painted along the edges of his body, so it moves
 * and bends the way he does. What keeps its shape, such as a hat, is drawn round (0, 0) and put in its place on him.
 */
import { at, type Body, type Side, type XY } from './body';
import { around, band, BLUE, cloth, corners, dot, draw, fill, GOLD, ink, KNIT, NAVY, oval, through, WHITE, type C, type Colors } from './cloth';
import { COLORS } from './draw';
import { BEANIE, drawBeanie, drawCap, drawCrown, drawFarCup, drawFarFlap, drawFurHat, drawGoggles, drawHelmet, drawPhones, drawShades } from './headwear';
import { CORAL, DENIM, drawBib, drawBoots, drawOveralls, drawPants, drawShorts, drawSlides, drawSneakers, drawTrack, PANTS, STITCH, turnUp } from './legwear';
import { outfit, type ItemId, type Outfit } from './outfit';
import { drawFleeceCollar, drawHood, drawHoodDown, drawJerseyCollar, FLEECE, HOODIE, HOOPS, JERSEY, PARKA, ribs, SWEATER, TSHIRT } from './shirts';
import { drawDrop } from './sui-coin';
import { levelOf, longOf, pinned, seenFrom, waistOf, type Legs, type Limb, type Paint, type Wearer } from './wearer';

/** also his gloves */
export const WOOL: Colors = ['#e2483d', '#b32f2c'];
export const PACK: Colors = ['#2b3142', '#1a1f2d'];
export const BAG: Colors = ['#1fb5a8', '#138a80'];

// ---------- round his neck and down his back ----------
/** The part of the scarf that goes round the back of his neck. */
function drawScarfBack(c: C) {
	c.fillStyle = WOOL[1];
	c.beginPath();
	c.moveTo(-17.5, -83);
	c.quadraticCurveTo(-14, -92, 0.5, -92);
	c.quadraticCurveTo(15, -92, 18.5, -83);
	c.quadraticCurveTo(0, -70, -17.5, -83);
	c.closePath();
	c.fill();
	ink(c, 1.6);
}
/** A red knitted scarf. Its loose end hangs down in front and sways. */
function drawScarf(c: C, t: number) {
	const sway = Math.sin(t * 2.4) * 1.6;
	const end = new Path2D();
	end.moveTo(2, -70);
	end.lineTo(13, -71);
	end.quadraticCurveTo(17, -58, 16 + sway, -44);
	end.lineTo(4.5 + sway, -42.5);
	end.quadraticCurveTo(5, -57, 2, -70);
	end.closePath();
	c.strokeStyle = COLORS.outline;
	c.lineCap = 'round';
	c.lineWidth = 3;
	c.beginPath();
	for (let i = 0; i < 4; i++) {
		c.moveTo(6.2 + i * 2.9 + sway, -43.4);
		c.lineTo(5.8 + i * 3 + sway * 1.5, -38.6);
	}
	c.stroke();
	c.strokeStyle = WHITE;
	c.lineWidth = 1.4;
	c.stroke();
	c.fillStyle = WOOL[0];
	c.fill(end);
	c.save();
	c.clip(end);
	c.fillStyle = WHITE;
	c.fillRect(-2, -52.5, 24, 4.2);
	c.fillStyle = WOOL[1];
	c.fillRect(-2, -72, 24, 7);
	c.restore();
	ink(c, 1.6, { path: end });
	const wrap = new Path2D();
	wrap.moveTo(-17.5, -84);
	wrap.quadraticCurveTo(0, -72, 18.5, -84);
	wrap.quadraticCurveTo(21, -79, 18, -74);
	wrap.quadraticCurveTo(0, -60, -17, -74);
	wrap.quadraticCurveTo(-20, -79, -17.5, -84);
	wrap.closePath();
	c.fillStyle = WOOL[0];
	c.fill(wrap);
	c.save();
	c.clip(wrap);
	c.fillStyle = WOOL[1];
	c.beginPath();
	c.moveTo(-20, -77);
	c.quadraticCurveTo(0, -64.5, 21, -77);
	c.lineTo(21, -60);
	c.lineTo(-20, -60);
	c.fill();
	c.restore();
	ink(c, 1.6, { path: wrap });
}
/** A gold medal with a white Sui drop, on a blue ribbon. */
export function drawMedal(c: C) {
	cloth(c, 1.27, BLUE[0], () => (corners(c, [[-16.6, -81], [0.5, -56], [17.6, -81], [12.6, -81], [0.5, -63.6], [-11.6, -81]]), c.closePath()), () => draw(c, WHITE, 1.2, () => corners(c, [[-14.4, -81.6], [0.5, -59.8], [15.4, -81.6]])));
	cloth(c, 1.27, GOLD[0], () => oval(c, 0.5, -56.8, 7.6, 7.6), () => {
		fill(c, GOLD[1], () => oval(c, 0.5, -56.8, 7.6, 7.6));
		fill(c, GOLD[0], () => oval(c, 1.4, -57.8, 7.2, 7.2));
	});
	draw(c, GOLD[1], 1.1, () => oval(c, 0.5, -56.8, 5.8, 5.8));
	drawDrop(c, 0.5, -57, 8.6);
}
/** The cape down his back, its hem swaying. It never lies on the ground. */
function drawCape(c: C, t: number, { body, tall = 1 }: Wearer) {
	const sway = Math.sin(t * 3) * 2;
	c.translate(0, -80);
	// cloth hangs down, also when he leans
	c.rotate(-0.6 * body.fit.back[2]);
	c.scale(1, tall);
	c.translate(0, 80);
	cloth(c, 0.8, BLUE[0], () => {
		c.moveTo(-12, -80);
		c.bezierCurveTo(-26, -62, -30, -36, -36 + sway, -12);
		c.quadraticCurveTo(-28, -17, -22, -9);
		c.quadraticCurveTo(-13, -15, -6, -7);
		c.quadraticCurveTo(4, -14, 11, -8);
		c.quadraticCurveTo(20, -15, 26, -9);
		c.quadraticCurveTo(31, -15, 37 + sway, -13);
		c.bezierCurveTo(30, -38, 26, -62, 12, -80);
		c.closePath();
	}, () => fill(c, BLUE[1], () => {
		for (const [top, hem, side] of [[-24, -30, -1], [21, 27, 1]]) {
			c.moveTo(top * 0.6, -70);
			c.quadraticCurveTo(top, -40, hem, 0);
			c.lineTo(hem + side * 7, 0);
			c.quadraticCurveTo(top + side * 3, -40, top * 0.6, -70);
			c.closePath();
		}
	}));
}
/** The collar of the cape, closed with a gold button. */
function drawCollar(c: C) {
	cloth(c, 0.8, BLUE[0], () => {
		c.moveTo(-15, -80);
		c.quadraticCurveTo(0, -68, 16, -80);
		c.lineTo(15, -74);
		c.quadraticCurveTo(0, -61, -14, -74);
		c.closePath();
	});
	dot(c, [0.5, -68], 5, '#ffcf5c', 1.4);
	dot(c, [-1, -69.6], 1.5, 'rgba(255,255,255,.85)');
}
/** A backpack behind him, with his mat rolled up on top of it. */
export function drawPack(c: C) {
	cloth(c, 0.9, PACK[0], () => {
		c.moveTo(-15.6, -80);
		c.quadraticCurveTo(-18.4, -66, -17.4, -53);
		c.quadraticCurveTo(-16.6, -49.6, -12, -49.4);
		c.lineTo(12, -49.4);
		c.quadraticCurveTo(16.6, -49.6, 17.4, -53);
		c.quadraticCurveTo(18.4, -66, 15.6, -80);
		c.closePath();
	}, () => fill(c, PACK[1], () => corners(c, [[-20, -84], [-13, -84], [-14, -46], [-20, -46]])));
	const mat = () => {
		c.moveTo(-17.4, -87.6);
		c.lineTo(17.4, -87.6);
		c.quadraticCurveTo(20.6, -84.2, 17.4, -80.8);
		c.lineTo(-17.4, -80.8);
		c.quadraticCurveTo(-20.6, -84.2, -17.4, -87.6);
		c.closePath();
	};
	cloth(c, 0.9, '#ff9a4d', mat, () => {
		fill(c, '#e0742a', () => corners(c, [[-22, -83.4], [22, -83.4], [22, -78], [-22, -78]]));
		draw(c, PACK[0], 2.2, () => {
			corners(c, [[-13.4, -89], [-13.4, -79]]);
			corners(c, [[13.4, -89], [13.4, -79]]);
		});
	});
}
/** The straps of the backpack, over his shoulders and closed on his chest. */
function drawStraps(c: C, { body: { trunk }, line }: Wearer) {
	const clip = () => corners(c, [at(trunk, 0.2, 0.34), at(trunk, 0.8, 0.34)]);
	const straps = () => {
		for (const m of [0, 1]) through(c, [[0.24, -0.14], [0.22, 0], [0.19, 0.16], [0.13, 0.32], [0, 0.46], [-0.2, 0.56]].map(([u, v]) => at(trunk, m ? 1 - u : u, v)), true);
	};
	c.save();
	c.beginPath();
	band(c, trunk, -0.2, 1);
	c.clip();
	draw(c, COLORS.outline, 1.6 + line * 2, clip);
	draw(c, PACK[0], 1.6, clip);
	draw(c, COLORS.outline, 3.4 + line * 2, straps);
	draw(c, PACK[0], 3.4, straps);
	draw(c, '#4a5470', 0.8, straps);
	cloth(c, line * 0.8, '#8ad4ff', () => {
		corners(c, [at(trunk, 0.43, 0.305), at(trunk, 0.57, 0.305), at(trunk, 0.57, 0.375), at(trunk, 0.43, 0.375)]);
		c.closePath();
	});
	c.restore();
}

// ---------- round his hips ----------
/** One half of a striped swim ring. It lies flat round his hips, and the middle of its hole is at (0, 0). */
function drawRing(c: C, front: boolean) {
	const from = front ? 0 : Math.PI;
	const to = from + Math.PI;
	/** Goes along it. `out` is 0 at the hole and 1 on the outside, and `less` takes some of it away in the middle. */
	const along = (a: number, b: number, out: number, less = 0) => {
		for (let i = 0; i <= 24; i++) {
			const angle = a + ((b - a) * i) / 24;
			const o = out - less * Math.sin(angle);
			c.lineTo(Math.cos(angle) * (14.6 + 9.4 * o), Math.sin(angle) * (5.2 + 5 * o) + 1.6 * o);
		}
	};
	const part = (color: string, a: number, b: number, inner = 0, less = 0) => {
		c.beginPath();
		along(a, b, 1);
		along(b, a, inner, less);
		c.closePath();
		c.fillStyle = color;
		c.fill();
	};
	// the back half goes on a little under the front half, so no gap shows where they meet
	const more = front ? 0 : 0.05;
	part('#ffffff', from - more, to + more);
	for (const mid of [from + Math.PI / 8, from + (Math.PI * 5) / 8]) part('#4da2ff', mid - 0.4, mid + 0.4);
	// behind him it is in his shade, in front only its lower side is
	if (front) part('rgba(20,45,90,.17)', from, to, 0.94, 0.42);
	else part('rgba(20,45,90,.17)', from - more, to + more);
	for (const out of [1, 0]) {
		c.beginPath();
		along(from, to, out);
		ink(c, 1);
	}
}

/** How far down his trunk his belt goes round him. */
const beltOf = (body: Body) => waistOf(body) + 0.07;
/** A small bag on a belt round his hips. */
function drawBag(c: C, { body, line }: Wearer) {
	const { trunk } = body;
	const v = beltOf(body);
	cloth(c, line, NAVY[0], () => band(c, trunk, v - 0.035, v + 0.035, { bow: [1.6, 1.6] }));
	const [[x, y], [ax, ay], [bx, by]] = [0.5, 0, 1].map((u) => at(trunk, u, v));
	c.save();
	c.translate(x, y + 2.6);
	c.rotate(Math.atan2(by - ay, bx - ax));
	drawPouch(c, line);
	c.restore();
}
/** The bag itself, with its middle at (0, 0). */
export function drawPouch(c: C, line: number) {
	cloth(c, line, BAG[0], () => {
		c.moveTo(-6.4, -4.6);
		c.quadraticCurveTo(0, -5.6, 6.4, -4.6);
		c.quadraticCurveTo(8.4, -4.2, 8.2, -1.6);
		c.bezierCurveTo(8, 3.4, 5.4, 5, 0, 5);
		c.bezierCurveTo(-5.4, 5, -8, 3.4, -8.2, -1.6);
		c.quadraticCurveTo(-8.4, -4.2, -6.4, -4.6);
		c.closePath();
	}, () => {
		fill(c, BAG[1], () => {
			c.moveTo(-10, -6);
			c.lineTo(-4.6, -6);
			c.quadraticCurveTo(-6.6, 1, -2, 6);
			c.lineTo(-10, 6);
			c.closePath();
		});
		draw(c, COLORS.outline, 1, () => {
			c.moveTo(-6.6, -1.6);
			c.quadraticCurveTo(0, -0.4, 6.6, -1.6);
		});
	});
	draw(c, COLORS.outline, 2.2, () => corners(c, [[4.8, -1.2], [5.4, 1.4]]));
	draw(c, GOLD[0], 1.1, () => corners(c, [[4.8, -1.2], [5.4, 1.4]]));
}

// ---------- on his hands ----------
/** The color of his fists in what he has on them. */
export const handsIn = ({ hands }: Outfit) => hands && (hands === 'mittens' ? BEANIE[0] : WOOL[0]);
/** Blue mittens of the same wool as his beanie, with a long white cuff. */
const drawMitten: Limb = (c, { body: { arms, hands }, line, hand }, side) => {
	const arm = arms[side], [x, y, rx, ry] = hands[side];
	hand?.(side, ...BEANIE);
	// all round his hand, and from there into the cuff
	const wool = around([
		...Array.from({ length: 28 }, (_, i): XY => [x + Math.cos((i / 14) * Math.PI) * rx, y + Math.sin((i / 14) * Math.PI) * ry]),
		at(arm, 0.04, 0.95),
		at(arm, 0.96, 0.95),
	]);
	cloth(c, line, BEANIE[0], () => (corners(c, wool), c.closePath()), () => {
		fill(c, BEANIE[1], () => corners(c, [[x - rx - 8, y - ry - 8], [x - rx * 0.4, y - ry - 8], [x - rx * 0.5, y], [x - rx * 0.1, y + ry + 2], [x - rx - 8, y + ry + 2]]));
		// his thumb
		const m = side ? -1 : 1;
		draw(c, COLORS.outline, 0.9, () => {
			c.moveTo(x + m * rx * 0.3, y - ry * 0.5);
			c.quadraticCurveTo(x + m * rx * 0.1, y + ry * 0.35, x + m * rx * 0.72, y + ry * 0.3);
		});
	});
	cloth(c, line, WHITE, () => band(c, arm, 0.83, 1, { u: [-0.08, 1.08], bow: [0.6, 0.8] }), () => draw(c, KNIT, 0.9, () => ribs(c, arm, 0.86, 1, 5)));
};
/** Red gloves with a knitted cuff. */
const drawGlove: Limb = (c, him, side) => {
	const arm = him.body.arms[side];
	him.hand?.(side, ...WOOL);
	cloth(c, him.line, WHITE, () => band(c, arm, 0.9, 1, { u: [-0.06, 1.06], bow: [0.6, 0.8] }), () => draw(c, KNIT, 0.9, () => ribs(c, arm, 0.92, 1, 5)));
};

// ---------- getting dressed ----------
/** What lies round his neck. On a shirt alone the collar looks different: item-art.ts draws it. */
const collar = (paint: (c: C) => void): Paint => (c, him) => {
	if (!him.empty) pinned('neck', paint)(c, him);
};
interface Clothes {
	/** behind all of him */
	behind?: Paint;
	/** a jacket goes over a bib, and a shirt under it */
	jacket?: boolean;
	/** on his legs, and what goes round their ends */
	legs?: Legs;
	hem?: Legs;
	/** its cloth, for his knees when they are in front, and whether it ends above them */
	knee?: { cloth: Colors; short?: boolean };
	/** on his trunk, under his arms */
	trunk?: Paint;
	/** what hangs over his chest ends this far down his trunk */
	low?: (body: Body) => number;
	/** and what goes round his hips begins this far down */
	high?: (body: Body) => number;
	bib?: Paint;
	feet?: Legs;
	/** on one of his arms */
	arm?: Limb;
	/** round his head or his neck, behind his face and his beard */
	hood?: Paint;
	/** in front of all of him */
	front?: Paint;
}
const CLOTHES: Record<ItemId, Clothes> = {
	goggles: { front: pinned('eyes', drawGoggles) },
	pants: { legs: drawPants, hem: turnUp(PANTS[0], 0.85, 0.93), knee: { cloth: PANTS } },
	parka: { ...PARKA, hood: drawHood, jacket: true },
	furhat: { behind: pinned('brow', drawFarFlap), front: pinned('brow', drawFurHat) },
	cap: { front: pinned('brow', drawCap) },
	slides: { feet: drawSlides },
	tee: TSHIRT,
	track: { legs: drawTrack, hem: turnUp('#33497f', 0.86, 0.93), knee: { cloth: NAVY } },
	crown: { front: pinned('brow', drawCrown) },
	medal: { hood: pinned('neck', drawMedal), low: (body) => levelOf(body, 'neck', -47) },
	beanie: { front: pinned('brow', drawBeanie) },
	mittens: { arm: drawMitten },
	gloves: { arm: drawGlove },
	hoodie: { ...HOODIE, hood: collar(drawHoodDown) },
	sweater: SWEATER,
	phones: { behind: pinned('brow', drawFarCup), front: pinned('brow', (c, _, { body }) => drawPhones(c, seenFrom(body, 'brow', 'ear'))) },
	cape: { behind: pinned('back', drawCape), hood: pinned('neck', drawCollar), low: () => 0.34 },
	bag: { trunk: drawBag, high: (body) => beltOf(body) - 4 / longOf(body) },
	fleece: { ...FLEECE, hood: collar(drawFleeceCollar), jacket: true },
	overalls: { legs: drawOveralls, hem: turnUp(STITCH, 0.84, 0.93), knee: { cloth: DENIM }, bib: drawBib },
	pack: { behind: pinned('back', drawPack), trunk: drawStraps, low: () => 0.4 },
	ring: { behind: pinned('hips', (c) => drawRing(c, false)), trunk: pinned('hips', (c) => drawRing(c, true)), high: (body) => levelOf(body, 'hips', 3.4) },
	jersey: { ...JERSEY, hood: collar(drawJerseyCollar) },
	shorts: { legs: drawShorts, knee: { cloth: CORAL, short: true } },
	sneakers: { feet: drawSneakers },
	hoops: HOOPS,
	shades: { front: pinned('eyes', drawShades) },
	scarf: { behind: pinned('neck', drawScarfBack), front: pinned('neck', drawScarf) },
	boots: { feet: drawBoots },
	helmet: { front: pinned('brow', drawHelmet) },
};

/** He is dressed step by step, between the parts of a drawing: behind him, on his body under his arms, round his hips, on a leg he has up in front, round his head and his neck behind his face, and in front of all of him. */
export type Step = 'behind' | 'body' | 'hips' | 'raised' | 'hood' | 'front';

/** One step of dressing him in what he has on. */
export function dress(c: C, step: Step, wearer: Wearer, on: Outfit = outfit()) {
	const get = (place: keyof Outfit): Clothes => (on[place] ? CLOTHES[on[place]] : {});
	const him = { ...wearer, low: Math.max(0, ...(['back', 'neck'] as const).map((place) => get(place).low?.(wearer.body) ?? 0)), high: get('hips').high?.(wearer.body) };
	const { raised } = him.body;
	if (step === 'behind') for (const place of ['back', 'hips', 'neck', 'head'] as const) get(place).behind?.(c, him);
	if (step === 'body') {
		const sides = ([0, 1] as const).filter((side) => side !== raised?.leg);
		const { legs, hem, bib, knee } = get('legs');
		const { trunk: shirt, jacket } = get('body');
		// with a bib his shirt goes into his pants, but a jacket goes over it all
		const inside = bib && !jacket;
		if (inside) shirt?.(c, { ...him, bib: true });
		bib?.(c, him);
		legs?.(c, him, sides);
		if (!inside) shirt?.(c, him);
		get('back').trunk?.(c, him);
		if (legs || on.body) him.knees?.(knee?.cloth, knee?.short);
		hem?.(c, him, sides);
		get('feet').feet?.(c, him, sides);
	}
	if (step === 'hips') get('hips').trunk?.(c, him);
	if (step === 'raised' && raised) {
		get('legs').legs?.(c, him, [raised.leg]);
		get('legs').hem?.(c, him, [raised.leg]);
		get('feet').feet?.(c, him, [raised.leg]);
	}
	if (step === 'hood') {
		get('body').hood?.(c, him);
		// a scarf hides the collar of his cape
		if (on.neck !== 'scarf') get('back').hood?.(c, him);
		get('neck').hood?.(c, him);
	}
	if (step === 'front') for (const place of ['neck', 'eyes', 'head'] as const) get(place).front?.(c, him);
}
/** The sleeve and the glove on one of his arms. */
export function dressArm(c: C, side: Side, him: Wearer, on: Outfit = outfit()) {
	if (on.body) CLOTHES[on.body].arm?.(c, him, side);
	if (on.hands) CLOTHES[on.hands].arm?.(c, him, side);
}
/** A drawing that is painted whole, with what he wears behind it and over it. */
export function dressed(c: C, him: Wearer, { paint, spare, again }: {
	paint: () => void;
	/** From here on only what is beside the parts of him that are nearer to us shows. */
	spare: (step: 'body' | 'hips') => void;
	/** his head once more, over what he wears */
	again: () => void;
}) {
	const on = outfit();
	const close = on.body || on.legs || on.feet || on.hands || on.back || on.neck === 'medal';
	const lap = him.body.raised?.lap;
	const under = (...steps: ('body' | 'hips')[]) => {
		c.save();
		spare(steps[0]);
		for (const step of steps) dress(c, step, him, on);
		c.restore();
	};
	dress(c, 'behind', him, on);
	paint();
	if (close || (on.hips && !lap)) under('body', ...(lap ? [] : ['hips' as const]));
	if (close) dress(c, 'raised', him, on);
	if (on.hips && lap) under('hips');
	if (close) {
		for (const arm of [0, 1] as const) dressArm(c, arm, him, on);
		dress(c, 'hood', him, on);
		again();
	}
	dress(c, 'front', him, on);
}
