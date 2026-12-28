/** What stands at the top of the screen in a run, and how a score is written there and everywhere else. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BlizzardGlide } from '../src/games/glide.js';
import { IcebergHop } from '../src/games/hop.js';
import { AvalancheRun } from '../src/games/runner.js';
import { SlipperySlope } from '../src/games/slide.js';
import { SnowballStack } from '../src/games/stack.js';
import type { Game } from '../src/games/types.js';
import { bestLine, points } from '../src/lib/best.js';
import { Paper, standInBrowser } from './paper.js';

standInBrowser();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Open = Game & Record<string, any>;
const sfx = new Proxy({}, { get: () => () => undefined });

/** The words on the screen once `set` was put into a run that has just begun. */
function words(Kind: new (host: never) => Game, set: object) {
	const game = new Kind({ sfx, onOver() {} } as never) as Open;
	game.resize(1130, 635, 37);
	game.start();
	game.update(1 / 60);
	Object.assign(game, set);
	const paper = new Paper();
	game.draw(paper.getContext() as never, 1, 1 / 60);
	return paper.words;
}

test('a score is written the same way everywhere, whatever language the browser speaks', () => {
	assert.equal(points(0), '0');
	assert.equal(points(999), '999');
	assert.equal(points(1234567), '1,234,567');
	assert.equal(bestLine(12345, false), 'Best 12,345');
	const runs: [new (host: never) => Game, object][] = [
		[AvalancheRun, { score: () => 12345 }],
		[SlipperySlope, { score: 12345 }],
		[SnowballStack, { score: 12345 }],
		[BlizzardGlide, { meters: () => 12345 }],
		[IcebergHop, { score: 12345 }],
	];
	for (const [Kind, set] of runs) assert.ok(words(Kind, set).includes('12,345'), `${Kind.name}: ${words(Kind, set)}`);
	const file = (path: string) => readFileSync(new URL(`../src/components/${path}.tsx`, import.meta.url), 'utf8');
	assert.match(file('GameStage'), /className="score-big"[^>]*>\s*\{points\(result\.score\)\}\s*</);
	assert.match(file('GameStage'), /: bestLine\(best, false\)\}/);
	assert.match(file('Leaderboard'), /className="pts">\{points\(r\.score\)\}</);
});

test('the small line under the score is in small letters, and a row of Perfects has one name in all games', () => {
	assert.ok(words(AvalancheRun, { shield: true }).includes('shield'));
	assert.ok(words(SnowballStack, { streak: 3 }).includes('streak ×3'));
	assert.ok(words(IcebergHop, { combo: 3 }).includes('streak ×3'));
	assert.ok(words(SlipperySlope, { streak: 3 }).includes('streak ×3'));
	// points count double from the third place on
	assert.ok(words(SlipperySlope, { level: 25 }).some((text) => /^Puzzle 26 {2}×\d$/.test(text)));
});
