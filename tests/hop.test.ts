import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MORNING, NIGHT } from '../src/games/dawn.js';
import { IcebergHop } from '../src/games/hop.js';
import type { RunResult } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';

const sfx = new Proxy({}, { get: () => () => undefined });

interface Floe {
	id: number;
	x: number;
	baseX: number;
	w: number;
	cracked: boolean;
	drift: number;
	/** How far off the middle a bottle stands, if there is one. */
	bottle: number | null;
}
interface Inside {
	floes: Floe[];
	score: number;
	combo: number;
	cur: number;
	lx: number;
	best: number;
	flagId: number | null;
	land(): void;
	finish(): void;
}

function start(wide = 1130, best = 0) {
	standInBrowser();
	const ends: RunResult[] = [];
	const game = new IcebergHop({ sfx, onOver: (end: RunResult) => ends.push(end) } as never);
	game.resize(wide, 635);
	game.best = best;
	game.start();
	return { game, run: game as unknown as Inside, ends };
}
/** Lofi comes down on the next ice, this far off its middle. */
function hop(run: Inside, off: (floe: Floe) => number) {
	const next = run.floes.find((f) => f.id === run.cur + 1)!;
	Object.assign(next, { cracked: false, drift: 0, x: next.baseX });
	run.lx = next.x + off(next);
	run.land();
	return next;
}
const settle = (game: IcebergHop, frames: number) => {
	for (let i = 0; i < frames; i++) game.update(1 / 60);
};

test('Iceberg Hop: landing on a bottle is worth 5, keeps the combo, and takes the bottle', () => {
	const { game, run, ends } = start();
	const next = () => run.floes.find((f) => f.id === run.cur + 1)!;
	next().bottle = null;
	hop(run, () => 0);
	assert.deepEqual([run.score, run.combo], [2, 1], 'a Perfect first');
	next().bottle = 24;
	const floe = hop(run, () => 27);
	assert.deepEqual([run.score, run.combo], [2 + 1 + 5, 1], 'one for the ice and five for the bottle');
	assert.equal(floe.bottle, null, 'the bottle is gone');
	next().bottle = null;
	hop(run, () => 0);
	assert.deepEqual([run.score, run.combo], [8 + 1 + 2, 2], 'the combo goes on');
	next().bottle = 24;
	const missed = hop(run, () => -24);
	assert.deepEqual([run.score, run.combo], [12, 0], 'the other side of the ice is just the ice');
	assert.equal(missed.bottle, 24);
	settle(game, 1);
	run.finish();
	assert.deepEqual(ends[0].stats.find((s) => s.label === 'Bottles'), { label: 'Bottles', value: '1' });
	assert.equal(ends[0].stats.length, 4);
});

test('Iceberg Hop: bottles stand on some of the ice, never two in a row, clear of the middle and of the edge', () => {
	let ice = 0;
	let bottles = 0;
	for (let i = 0; i < 40; i++) {
		const { run } = start(6000);
		for (const [k, f] of run.floes.entries()) {
			ice++;
			if (f.bottle === null) continue;
			bottles++;
			assert.ok(f.id >= 2, 'the first jump is only a jump');
			assert.equal(run.floes[k - 1].bottle, null, 'two in a row');
			assert.ok(Math.abs(f.bottle) - 9 >= Math.max(6, f.w * 0.1), `bottle ${f.bottle} off the middle of ${f.w}`);
			assert.ok(Math.abs(f.bottle) <= f.w / 2 - 7, `bottle ${f.bottle} on ice ${f.w} wide`);
		}
	}
	assert.ok(bottles / ice > 0.12 && bottles / ice < 0.35, `${bottles} bottles on ${ice}`);
});

test('Iceberg Hop: no bottle stands on the ice with the flag', () => {
	for (let i = 0; i < 40; i++) {
		const { game, run } = start(1130, 4 + i);
		for (let k = 0; k < 90 && run.flagId === null; k++) {
			hop(run, (f) => f.w * 0.4);
			settle(game, 40);
		}
		assert.equal(run.floes.find((f) => f.id === run.flagId)?.bottle, null);
	}
});

test('Iceberg Hop: the night turns into morning the farther Lofi gets, a little at a time', () => {
	const { game, run } = start();
	const sky = () => {
		const paper = new Paper();
		game.draw(paper.getContext() as never, 1);
		return paper.stops.slice(0, NIGHT.sky.length);
	};
	const rgb = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
	const apart = (a: string[], b: string[]) => Math.max(...a.map((color, i) => Math.hypot(...rgb(color).map((v, k) => v - rgb(b[i])[k]))));
	assert.ok(apart(sky(), NIGHT.sky) < 2, 'it starts at night');
	let last = sky();
	let most = 0;
	for (run.score = 0; run.score < 130; run.score += 5) {
		settle(game, 60);
		const now = sky();
		most = Math.max(most, apart(now, last));
		last = now;
		if (run.score <= 15) assert.ok(apart(now, NIGHT.sky) < 12, `still night at ${run.score}`);
	}
	settle(game, 600);
	assert.ok(apart(sky(), MORNING.sky) < 3, 'and it is morning at 130');
	assert.ok(most < 60, `the sky never jumps: ${most}`);
	game.state = 'idle';
	game.reset();
	assert.ok(apart(sky(), NIGHT.sky) < 2, 'the next run starts at night again');
});
