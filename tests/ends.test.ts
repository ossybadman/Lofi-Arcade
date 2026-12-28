/** What the end screens say. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IcebergHop } from '../src/games/hop.js';
import { SlipperySlope } from '../src/games/slide.js';
import { SnowballStack } from '../src/games/stack.js';
import type { Game, RunResult } from '../src/games/types.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Open = Game & Record<string, any>;
const sfx = new Proxy({}, { get: () => () => undefined });

function begin(Kind: new (host: never) => Game) {
	const results: RunResult[] = [];
	const game = new Kind({ sfx, onOver: (result: RunResult) => results.push(result) } as never) as Open;
	game.resize(1130, 635, 37);
	game.start();
	return { game, results };
}
const said = ({ stats }: RunResult) => Object.fromEntries(stats.map(({ label, value }) => [label, value]));

test('Snowball Stack: a tower that topples still counts every snowball on it, and how high it was', () => {
	const { game, results } = begin(SnowballStack);
	const [stone] = game.balls;
	const ground = stone.y + stone.r;
	let highest = stone.y - stone.r;
	/** the next snowball lands this far off the middle */
	const drop = (off: number) => {
		const top = game.top();
		const r = game.swingR;
		const sum = r + top.r;
		const y = top.y - Math.sqrt(sum * sum * (1 - off * off));
		highest = Math.min(highest, y - r);
		game.land({ x: top.x + sum * off, y, r, vx: 0, vy: 0, golden: false }, top, sum * off, sum, y);
	};
	for (const off of [0, 0, 0, 0, 0]) drop(off);
	assert.equal(game.state, 'play');
	// the first of these stays on, and with the second the tower leans too far
	drop(0.4);
	assert.equal(game.state, 'play');
	drop(0.4);
	assert.equal(game.state, 'ending');
	for (let i = 0; i < 600 && !results.length; i++) game.update(1 / 60);
	assert.equal(results.length, 1);
	assert.equal(said(results[0]).Snowballs, '7');
	assert.equal(said(results[0]).Height, `${((ground - highest) / 100).toFixed(1)} m`);
	assert.equal(said(results[0]).Perfects, '5');

	// and the next run counts from the start again
	game.start();
	drop(0);
	game.fail('Missed the tower');
	for (let i = 0; i < 600 && results.length < 2; i++) game.update(1 / 60);
	assert.equal(said(results[1]).Snowballs, '1');
});

test('a flawless move is called Perfect in every game that has one', () => {
	for (const Kind of [SlipperySlope, SnowballStack, IcebergHop]) {
		const { game, results } = begin(Kind);
		game.finish();
		assert.equal(said(results[0]).Perfects, '0', Kind.name);
	}
});
