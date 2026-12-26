import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SlipperySlope } from '../src/games/slide.js';
import { Paper, standInBrowser } from './paper.js';

const sfx = new Proxy({}, { get: () => () => undefined });

test('Slippery Slope: the board and its shadow are never cut off, in every theme', () => {
	standInBrowser();
	for (const level of [0, 10, 20, 30, 40]) {
		const game = new SlipperySlope({ sfx, onOver() {} } as never);
		game.resize(1130, 635);
		(game as unknown as { level: number }).level = level;
		const screen = new Paper();
		game.draw(screen.getContext() as never, 0);

		const { board } = game as unknown as { board: Paper };
		assert.ok(board.right > 600 && board.bottom > 800, 'the board was drawn');
		assert.ok(board.right <= board.width, `puzzle ${level + 1}: drawn ${board.right} wide in a picture ${board.width} wide`);
		assert.ok(board.bottom <= board.height, `puzzle ${level + 1}: drawn ${board.bottom} high in a picture ${board.height} high`);
		const [, w, h] = screen.pictures.find(([what]) => what === board)!;
		assert.deepEqual([w * 2, h * 2], [board.width, board.height], 'the picture is shown at its own size');
	}
});
