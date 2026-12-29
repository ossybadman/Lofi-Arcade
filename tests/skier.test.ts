import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawFigure, stance } from '../src/games/lofi-figure.js';
import { keepOnly, type ItemId } from '../src/games/outfit.js';
import { AvalancheRun } from '../src/games/runner.js';
import { SHADE } from '../src/games/skier.js';
import { Spring } from '../src/games/spring.js';
import type { Game } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';
import { CLOTH, wearing } from './wearing.js';
import { yeti } from './yeti.js';

standInBrowser();
keepOnly(() => false);
const sfx = new Proxy({}, { get: () => () => undefined });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Open = Game & Record<string, any>;

/** A run on an empty slope, once he rides steadily. */
function ride(hz = 60) {
	const game = new AvalancheRun({ sfx, onOver() {} } as never) as unknown as Open;
	game.resize(1130, 635, 37);
	game.start();
	Object.assign(game, { objs: [], strew() {} });
	run(game, 1, hz);
	return game;
}
function run(game: Open, seconds: number, hz = 60) {
	for (let i = 0; i < Math.round(seconds * hz); i++) game.update(1 / hz);
}
/** Lofi as the game shows him now, measured from the spot on the slope he skis on. */
function him(game: Open) {
	const paper = new Paper();
	game.draw(paper.getContext() as CanvasRenderingContext2D, 1, 1 / 60);
	const all = yeti(paper);
	assert.ok(all, 'he is there');
	const at = ([x, y]: [number, number]): [number, number] => [x - game.px - (game.vw / 2 - game.camX), y - game.py];
	return { ...all, shades: all.shades.map(at), knees: all.knees.map((loop) => loop.map(at)), feet: all.feet.map(at), fists: all.fists.map(at), head: at(all.head), skis: all.skis.map((ski) => ({ ...ski, at: at(ski.at) })), poles: all.poles.map(({ top, tip }) => ({ top: at(top), tip: at(tip) })) };
}
/** How far each fist is out from the line between his feet and his head. */
const reach = ({ fists }: ReturnType<typeof him>) => [-fists[0][0], fists[1][0]];

test('he faces us on two skis that point down the slope, one under each foot, with a pole in each fist', () => {
	const { feet, fists, head, skis, poles } = him(ride());
	assert.ok(feet[0][0] < -4 && feet[1][0] > 4 && Math.abs(feet[0][1] - feet[1][1]) < 1, `${feet}`);
	assert.ok(Math.abs(head[0]) < 4 && head[1] < -50, `${head}`);
	assert.equal(skis.length, 2);
	skis.forEach((ski, i) => {
		assert.ok(Math.abs(ski.at[0] - feet[i][0]) < 3, 'under his foot');
		assert.ok(Math.abs(ski.points) < 0.1, 'straight down');
	});
	assert.equal(poles.length, 2);
	poles.forEach(({ top, tip }, i) => {
		assert.ok(Math.hypot(top[0] - fists[i][0], top[1] - fists[i][1]) < 8, 'its top is in his fist');
		assert.ok(tip[1] > top[1] + 15 && Math.abs(tip[0]) > Math.abs(top[0]), 'its tip is down and out');
	});
});

test('steering he leans into the turn, swings his outside arm out, points his skis that way and looks there', () => {
	for (const [key, way] of [['ArrowLeft', -1], ['ArrowRight', 1]] as const) {
		const game = ride();
		const straight = him(game);
		game.keyDown(key);
		run(game, 0.6);
		const now = him(game);
		const [outside, inside] = way > 0 ? [0, 1] : [1, 0];
		assert.equal(now.way, way);
		assert.ok((now.head[0] - straight.head[0]) * way > 10, `he leans: ${now.head}`);
		assert.ok(reach(now)[outside] - way * 0 > reach(now)[inside] + 5 || now.fists[outside][1] < now.fists[inside][1] - 8, `his outside arm is out: ${now.fists}`);
		assert.ok(now.skis.every(({ points }) => points * way > 0.2), `his skis: ${now.skis.map(({ points }) => points)}`);
		assert.ok(now.head[1] > straight.head[1] + 2, 'he sinks into his knees');
	}
});

test('he answers at once: a moment after you steer his skis point that way and he leans', () => {
	const game = ride();
	const straight = him(game);
	game.keyDown('ArrowRight');
	run(game, 0.1);
	const soon = him(game);
	run(game, 0.6);
	const end = him(game);
	assert.ok(soon.skis[0].points > 0.5 * end.skis[0].points, `skis: ${soon.skis[0].points} of ${end.skis[0].points}`);
	assert.ok(soon.head[0] - straight.head[0] > 0.2 * (end.head[0] - straight.head[0]), `head: ${straight.head[0]}, ${soon.head[0]}, ${end.head[0]}`);
});

test('he stays as wide as he is when he changes direction: only his head looks the other way', () => {
	const game = ride();
	const wide = (body: [number, number][]) => Math.max(...body.map(([x]) => x)) - Math.min(...body.map(([x]) => x));
	const still = wide(him(game).body);
	for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowLeft']) {
		game.keyDown(key);
		for (let i = 0; i < 30; i++) {
			game.update(1 / 60);
			assert.ok(wide(him(game).body) > still * 0.85, `${key}, moment ${i}`);
		}
		game.keyUp(key);
	}
	run(game, 1);
	assert.equal(him(game).way, -1, 'going straight again he keeps looking that way');
});

test('in a jump his arms go up over his head and his poles hang down, and they come down before he lands', () => {
	const game = ride();
	const riding = him(game);
	Object.assign(game, { air: 0.8, airMax: 0.8 });
	run(game, 0.4);
	const up = him(game);
	assert.ok(up.feet[0][1] < riding.feet[0][1] - 35, 'he is off the snow');
	for (const i of [0, 1]) {
		assert.ok(up.fists[i][1] < up.head[1], `fist ${i} at ${up.fists[i]}, his head at ${up.head}`);
		assert.ok(Math.abs(up.poles[i].tip[0] - up.poles[i].top[0]) < 8 && up.poles[i].tip[1] > up.poles[i].top[1] + 15, 'the pole hangs');
	}
	run(game, 0.41);
	const touch = him(game);
	assert.ok(touch.fists.every(([, y]) => y > touch.head[1]), `his arms are on their way down as he lands: ${touch.fists}`);
	run(game, 1.2);
	const after = him(game);
	assert.ok(Math.hypot(after.head[0] - riding.head[0], after.head[1] - riding.head[1]) < 2, 'and he rides on');
	assert.ok(after.fists.every(([, y], i) => Math.abs(y - riding.fists[i][1]) < 3));
});

/** How far a line reaches to each side. */
const span = (loop: [number, number][]) => [Math.min(...loop.map(([x]) => x)), Math.max(...loop.map(([x]) => x))];
/** His knees are in front of him, one beside the other, and neither is further out than his skis. */
function forward({ knees, skis }: ReturnType<typeof him>, name: string) {
	assert.equal(knees.length, 2, `${name}: his knees come forward`);
	// seen along his skis, so it does not matter how far he leans
	const [[x0, y0], [x1, y1]] = skis.map(({ at }) => at);
	const lean = Math.atan2(y1 - y0, x1 - x0);
	const upright = ([x, y]: [number, number]): [number, number] => [x * Math.cos(lean) + y * Math.sin(lean), y * Math.cos(lean) - x * Math.sin(lean)];
	const [left, right] = knees.map((loop) => span(loop.map(upright)));
	assert.ok(left[1] < right[0] + 3, `${name}: one beside the other`);
	const [out, far] = skis.map(({ at }) => upright(at)[0]);
	assert.ok(left[0] > out - 8 && right[1] < far + 8, `${name}: ${left[0].toFixed(1)} and ${right[1].toFixed(1)}, his skis at ${out.toFixed(1)} and ${far.toFixed(1)}`);
}

test('he lands on his feet: his legs reach for the snow, his knees give way straight ahead, and he comes up again', () => {
	const game = ride();
	const riding = him(game);
	const tall = ({ head, feet }: typeof riding) => feet[0][1] - head[1];
	Object.assign(game, { air: 0.8, airMax: 0.8 });
	run(game, 0.79);
	assert.ok(tall(him(game)) > tall(riding) - 2, 'long legs just before he lands');
	run(game, 0.02);
	const film = Array.from({ length: 40 }, () => (game.update(1 / 60), him(game)));
	const deep = film.reduce((a, b) => (tall(a) < tall(b) ? a : b));
	assert.ok(tall(deep) < tall(riding) - 14, `${tall(deep).toFixed(1)} tall, and ${tall(riding).toFixed(1)} on his way`);
	assert.ok(film.indexOf(deep) < 14, 'at once');
	forward(deep, 'landing');
	assert.ok(deep.fists.every(([x], i) => Math.abs(x) > Math.abs(riding.fists[i][0]) + 3), 'his arms go out');
	run(game, 1);
	assert.ok(Math.abs(tall(him(game)) - tall(riding)) < 1.5);
});

test('on speed ice he goes right down: knees forward, head low, fists in front of him and his poles back under his arms', () => {
	const game = ride();
	const riding = him(game);
	game.boost = 1.6;
	run(game, 0.5);
	const fast = him(game);
	assert.ok(fast.head[1] - riding.head[1] > 16, `${riding.head} and ${fast.head}`);
	forward(fast, 'boost');
	for (const i of [0, 1]) {
		assert.ok(Math.abs(fast.fists[i][0]) < 11 && fast.fists[i][1] > fast.head[1], `${fast.fists}`);
		assert.ok(fast.poles[i].tip[1] < fast.poles[i].top[1] - 8 && Math.abs(fast.poles[i].tip[0]) > 14, 'his poles point back up the slope');
	}
	run(game, 0.6);
	game.keyDown('ArrowRight');
	run(game, 0.3);
	forward(him(game), 'boost, turning');
	game.keyUp('ArrowRight');
	run(game, 1.6);
	const after = him(game);
	assert.ok(Math.hypot(after.head[0] - riding.head[0], after.head[1] - riding.head[1]) < 2.5, 'and up again');
});

/** He runs into something right in front of him, a little to his right. */
function crash(type: string, set: object = {}) {
	const game = ride();
	const riding = him(game);
	Object.assign(game, { objs: [{ type, x: game.px + 6, y: game.py + 4, s: 1, vx: 0, rot: 0 }] }, set);
	game.update(1 / 60);
	return { game, riding };
}

test('a crash throws him down: off his feet, onto his bottom with his skis in the air, and up again', () => {
	for (const type of ['tree', 'rock', 'roller']) {
		const { game, riding } = crash(type);
		const film = Array.from({ length: 60 }, () => (game.update(1 / 60), him(game)));
		const off = ({ feet }: typeof riding) => Math.min(...feet.map(([, y]) => -y));
		const up = Math.max(...film.slice(0, 20).map(off)) - off(riding);
		assert.ok(up > 6, `${type}: he is thrown off the snow, ${up.toFixed(1)} up`);
		const sits = film.filter(({ head }) => -head[1] < -riding.head[1] * 0.72);
		assert.ok(sits.length > 12 && sits.length < 30, `${type}: he sits for ${sits.length} moments`);
		assert.ok(film.indexOf(sits[0]) > 8, 'not before he has been thrown');
		const { skis } = sits.at(-4)!;
		assert.ok(skis.every(({ points }) => Math.abs(points) > 1.9) && skis[0].points * skis[1].points < 0, 'his skis point up, and apart');
		run(game, 1);
		const after = him(game);
		assert.ok(Math.hypot(after.head[0] - riding.head[0], after.head[1] - riding.head[1]) < 2.5, `${type}: ${after.head}`);
	}
});

/** How many pieces of cloth and how many lines he is drawn with right now. */
function pieces(id?: ItemId) {
	return (game: Open) => {
		const paper = new Paper();
		game.draw(paper.getContext() as CanvasRenderingContext2D, 1, 1 / 60);
		const mine = paper.shapes.filter(({ color }) => color === (id ? CLOTH[id] : '#0c101a'));
		return mine.length;
	};
}
const ON_HIM: (ItemId | undefined)[] = [undefined, 'pants', 'overalls', 'shorts', 'sweater'];

test('nothing on him blinks: up again after a crash, every moment has as many pieces and lines as before it', () => {
	for (const id of ON_HIM)
		wearing(id ? [id] : [], () => {
			const count = pieces(id);
			const { game } = crash('tree');
			run(game, 1.1);
			const film = Array.from({ length: 120 }, () => (game.update(1 / 60), count(game)));
			assert.deepEqual([...new Set(film)], [count(ride())], `${id ?? 'nothing on'}: ${film.join('')}`);
		});
});

test('in his hardest turns his knees stay in his pants', () => {
	for (const id of ON_HIM)
		wearing(id ? [id] : [], () => {
			const [count, game] = [pieces(id), ride()];
			const before = count(game);
			for (const key of ['ArrowRight', 'ArrowLeft']) {
				game.keyDown(key);
				const film = Array.from({ length: 70 }, () => (game.update(1 / 60), count(game)));
				game.keyUp(key);
				assert.deepEqual([...new Set(film)], [before], `${id ?? 'nothing on'}, ${key}: ${film.join('')}`);
			}
		});
});

test('a knee does not jump out of his clothes: what it adds grows from nothing', () => {
	const look = (knees: number) => {
		const paper = new Paper();
		drawFigure(paper.getContext() as CanvasRenderingContext2D, 0, 0, 1, { joints: { ...stance({ crouch: 0.7 }), knees }, arms: [{ lift: 0.4 }, { lift: 0.4 }] });
		return [...paper.shapes, ...paper.pens].reduce((sum, { alpha }) => sum + alpha, 0);
	};
	const added = (id?: ItemId) => wearing(id ? [id] : [], () => [0.001, 0.1, 1].map((k) => look(k) - look(0)));
	// his bare knees have the shape of his leg until they come out of it, so they need not fade, and under his clothes one does not see them
	const bare = added();
	for (const id of ON_HIM.slice(1)) {
		const [start, some, all] = added(id).map((sum, i) => sum - bare[i]);
		assert.ok(all > 4 && start < 0.3 && some > start && some < all, `${id}: ${start}, ${some}, ${all}`);
	}
});

test('a crash has its stars round his head, and no fire', () => {
	const fiery = (color: unknown) => {
		const [r, g, b] = ((typeof color === 'string' && color.match(/^#(..)(..)(..)$/)) || []).slice(1).map((v) => parseInt(v, 16));
		return r > 200 && g > 100 && b < 140;
	};
	for (const shield of [false, true]) {
		const game = ride();
		Object.assign(game, { shield });
		// a crash finds him where he was drawn last
		him(game);
		game.objs = [{ type: 'tree', x: game.px + 6, y: game.py + 4, s: 1, vx: 0, rot: 0.5 }];
		let seen = 0;
		for (let i = 0; i < 60; i++) {
			game.update(1 / 60);
			const paper = new Paper();
			game.draw(paper.getContext() as CanvasRenderingContext2D, i / 60, 1 / 60);
			const x0 = game.vw / 2 - game.camX;
			for (const { color, loops } of paper.shapes) {
				if (!fiery(color)) continue;
				seen++;
				const [x, y] = [0, 1].map((k) => loops[0].reduce((sum, p) => sum + p[k], 0) / loops[0].length);
				assert.ok(Math.hypot(x - x0 - game.head.x, y - game.head.y) < 38, `${color} away from his head, ${i} frames after the hit`);
			}
		}
		assert.equal(seen > 0, !shield, shield ? 'the shield breaks without any' : 'the stars');
	}
});

test('he feels a crash at once: while the slope stands still for a moment he is already thrown', () => {
	const { game } = crash('tree');
	const [first, y] = [him(game), game.objs[0].y];
	run(game, 0.05);
	assert.equal(game.objs[0].y, y, 'the slope stands still');
	const now = him(game);
	const far = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
	assert.ok(now.fists.some((fist, i) => far(fist, first.fists[i]) > 5), `${first.fists} and ${now.fists}`);
});

test('his skis lie on the snow: right under each is its shade, and in a jump the shade stays on the slope', () => {
	const game = ride();
	const { skis, shades } = him(game);
	assert.equal(shades.length, 2);
	shades.forEach(([x, y], i) => assert.ok(Math.hypot(x - skis[i].at[0], y - skis[i].at[1]) < 2.5, `${x}, ${y}`));
	Object.assign(game, { air: 0.8, airMax: 0.8 });
	run(game, 0.4);
	const up = him(game);
	assert.ok(up.shades.every(([, y]) => Math.abs(y) < 8) && up.skis.every(({ at }) => at[1] < -30));
});

test('he glides on calm snow: at the edges of his skis nothing is thrown up, and nothing flickers', () => {
	for (const key of [null, 'ArrowLeft', 'ArrowRight']) {
		const game = ride();
		if (key) game.keyDown(key);
		run(game, 1);
		const { skis } = him(game);
		const [x0, y0] = [game.px + (game.vw / 2 - game.camX), game.py];
		for (let moment = 0; moment < 6; moment++) {
			const paper = new Paper();
			game.draw(paper.getContext() as CanvasRenderingContext2D, 1 + moment / 12, 0);
			const lines = paper.stamps.filter(([, by]) => skis.some(({ at: [x, y] }) => Math.hypot(by[4] - x0 - x, by[5] - y0 - y) < 3));
			// each ski, what is painted on it, and its shade
			assert.equal(lines.length, 12, `${key ?? 'straight on'}, moment ${moment}: ${lines.map(([from]) => from.slice(0, 12))}`);
		}
	}
});

test('his skis are a pair in the blue of our theme: the stripes on one are the mirror of those on the other', () => {
	const game = ride();
	const paper = new Paper();
	game.draw(paper.getContext() as CanvasRenderingContext2D, 1, 0);
	const { skis } = him(game);
	const [x0, y0] = [game.px + (game.vw / 2 - game.camX), game.py];
	const [left, right] = skis.map(({ at: [x, y] }) => paper.stamps.filter(([from, by]) => from !== SHADE && Math.hypot(by[4] - x0 - x, by[5] - y0 - y) < 1));
	assert.deepEqual(left.map(([from, , color]) => [from, color]), right.map(([from, , color]) => [from, color]));
	for (const [, , color] of left) {
		const [r, g, b] = [1, 3, 5].map((i) => parseInt(String(color).slice(i, i + 2), 16));
		assert.ok(b >= g && g >= r, `${color} is a blue or white`);
	}
	assert.ok(new Set(left.map(([, , color]) => color)).size >= 4, 'light and shade, stripes and a tip of its own');
	const way = ([, [a, b, c, d]]: (typeof left)[number]) => Math.sign(a * d - b * c);
	assert.equal(left.filter((part, i) => way(part) !== way(right[i])).length, 1, 'only the stripes');
});

test('his tracks are as wide as his skis and start right under them', () => {
	const game = ride();
	const paper = new Paper();
	game.draw(paper.getContext() as CanvasRenderingContext2D, 1, 1 / 60);
	const [x0, y0] = [game.px + (game.vw / 2 - game.camX), game.py];
	const { skis } = him(game);
	const tracks = paper.pens.filter(({ width, loops }) => width > 5 && width < 8 && loops[0].length > 20);
	assert.equal(tracks.length, 2);
	tracks.forEach(({ loops }, i) => {
		const [x, y] = loops[0].at(-1)!;
		assert.ok(Math.abs(x - x0 - skis[i].at[0]) < 1.5 && Math.abs(y - y0) < 1, `${x - x0}, his ski at ${skis[i].at[0]}`);
	});
});

test('his tracks have no gap where speed ice takes over', () => {
	const game = ride();
	game.boost = 1.6;
	run(game, 0.3);
	const paper = new Paper();
	game.draw(paper.getContext() as CanvasRenderingContext2D, 1, 1 / 60);
	const middle = game.px + (game.vw / 2 - game.camX);
	const tracks = paper.pens.filter(({ width, loops }) => width > 5 && width < 10 && loops[0].length > 2 && loops[0].every(([x]) => x < middle && x > middle - 12)).map(({ loops }) => loops[0]);
	assert.equal(tracks.length, 2, 'the ones from before and the fast ones');
	const [before, fast] = tracks.sort((a, b) => a[0][1] - b[0][1]);
	assert.ok(Math.abs(before.at(-1)![1] - fast[0][1]) < 0.5, `${before.at(-1)![1] - fast[0][1]}`);
});

test('he is never stiff: as he starts a turn, his head, his arm and his skis each move in their own time', () => {
	const game = ride();
	game.keyDown('ArrowRight');
	const arrives = { head: 0, arm: 0, skis: 0 };
	const film = Array.from({ length: 60 }, () => (game.update(1 / 60), him(game)));
	const end = film.at(-1)!;
	const start = film[0];
	const there = (of: (now: typeof end) => number) => film.findIndex((now) => Math.abs(of(now) - of(start)) > 0.9 * Math.abs(of(end) - of(start)));
	Object.assign(arrives, { head: there((n) => n.head[0]), arm: there((n) => n.fists[0][1]), skis: there((n) => n.skis[0].points) });
	assert.equal(new Set(Object.values(arrives)).size, 3, JSON.stringify(arrives));
});

test('he moves the same on a slow screen as on a quick one', () => {
	const [slow, quick] = [30, 120].map((hz) => {
		const game = ride(hz);
		game.keyDown('ArrowLeft');
		run(game, 0.3, hz);
		return him(game);
	});
	for (const i of [0, 1]) assert.ok(Math.hypot(slow.fists[i][0] - quick.fists[i][0], slow.fists[i][1] - quick.fists[i][1]) < 4, `${slow.fists[i]} and ${quick.fists[i]}`);
});

test('a spring goes after its goal, a little too far, and comes to rest there', () => {
	const spring = new Spring(0, 90, 10);
	const way = Array.from({ length: 180 }, () => spring.to(1, 1 / 60));
	assert.ok(way[5] < 0.7, 'it takes its time');
	assert.ok(Math.max(...way) > 1.05 && Math.max(...way) < 1.3, `${Math.max(...way)}`);
	assert.equal(way.at(-1), 1, 'right on it, and not swinging any more, however little');
	const [slow, quick] = [new Spring(0, 90, 10), new Spring(0, 90, 10)];
	for (let i = 0; i < 6; i++) slow.to(1, 1 / 20);
	for (let i = 0; i < 36; i++) quick.to(1, 1 / 120);
	assert.ok(Math.abs(slow.at - quick.at) < 0.02, `${slow.at} and ${quick.at}`);
});
