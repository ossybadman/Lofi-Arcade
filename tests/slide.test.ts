import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SlipperySlope } from '../src/games/slide.js';

const sfx = new Proxy({}, { get: () => () => undefined });

/** A stand in canvas that remembers how far right and down the shapes drawn on it reach, in its own pixels. */
class Paper {
	width = 0;
	height = 0;
	right = 0;
	bottom = 0;
	/** pictures drawn on it: what, and the size it was given */
	pictures: [what: unknown, w: number, h: number][] = [];

	getContext() {
		let at = { scale: 1, x: 0, y: 0 };
		const kept: (typeof at)[] = [];
		const methods: Record<string, (...n: number[]) => unknown> = {
			getTransform: () => ({ a: 2 }),
			save: () => kept.push({ ...at }),
			restore: () => (at = kept.pop() ?? at),
			scale: (s) => (at.scale *= s),
			translate: (x, y) => Object.assign(at, { x: at.x + x * at.scale, y: at.y + y * at.scale }),
			// the corners of a rounded box
			arcTo: (x1, y1, x2, y2) => {
				this.right = Math.max(this.right, at.x + Math.max(x1, x2) * at.scale);
				this.bottom = Math.max(this.bottom, at.y + Math.max(y1, y2) * at.scale);
			},
			drawImage: (what, _x, _y, w, h) => this.pictures.push([what, w, h]),
		};
		const context: object = new Proxy({}, { get: (_, name) => methods[String(name)] ?? (() => context), set: () => true });
		return context;
	}
}

test('Slippery Slope: the board and its shadow are never cut off, in every theme', () => {
	Object.assign(globalThis, { document: { createElement: () => new Paper() }, Path2D: class { moveTo() {} lineTo() {} closePath() {} }, Image: class {} });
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
