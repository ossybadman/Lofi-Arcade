/**
 * The big Lofi beside the words, in what he wears. With his flag he is the official picture, whole and untouched, and his
 * clothes are painted behind it and over it: along the edges of his body in body.ts, and never past the outlines in
 * flag-lines.ts. After a new best he is the drawing with the Sui coin, as in the games.
 */
import { bodyOf } from './body';
import { dressed } from './clothes';
import { ARM, HANDS, HEAD, LEG } from './flag-lines';
import { drawLofi } from './lofi';
import type { Wearer } from './wearer';

/** The room he has on the page, in the units of its drawing. */
export const ROOM = { x: -44, y: -44, w: 516, h: 750 };
/** The size of his picture there, where in it the foot he stands on is, and how many of these units one of his own is. */
export const SIZE = { w: 428, h: 657.65 };
export const FLAG = { x: 262, y: 640, s: 4.45 };
/** The same for the drawing with the coin. */
export const BIG = { x: 214, y: 640, s: 4.35 };

const paths = new Map<string, Path2D>();
const path = (line: string) => paths.get(line) ?? (paths.set(line, new Path2D(line)), paths.get(line)!);

/** Him in what he wears, in the units of the page's drawing: lifting the Sui coin, or with his flag, which is `picture`. */
export function drawBigLofi(c: CanvasRenderingContext2D, coin: boolean, picture: CanvasImageSource) {
	if (coin) return drawLofi(c, BIG.x, BIG.y, BIG.s, { pose: 'coin', shadow: false });
	/** Paints along the traced lines. */
	const traced = (paint: () => void) => {
		c.scale(1 / 20, 1 / 20);
		paint();
		c.scale(20, 20);
	};
	const paint = () => {
		c.save();
		c.scale(1 / FLAG.s, 1 / FLAG.s);
		c.translate(-FLAG.x, -FLAG.y);
		c.drawImage(picture, 0, 0, SIZE.w, SIZE.h);
		c.restore();
	};
	const him: Wearer = {
		body: bodyOf('flag'),
		line: 0.7,
		pen: 0.63,
		hand: (side, color, dark) => traced(() => {
			c.fillStyle = color;
			c.fill(path(HANDS[side].skin));
			c.fillStyle = dark;
			c.fill(path(HANDS[side].dusk));
		}),
	};
	c.save();
	c.translate(FLAG.x, FLAG.y);
	c.scale(FLAG.s, FLAG.s);
	dressed(c, him, {
		paint,
		// a swim ring lies on the leg he has up
		spare: (step) => traced(() => c.clip(path(`M-9999-9999h19998v19998h-19998z${ARM}${step === 'body' ? LEG : ''}`), 'evenodd')),
		again: () => {
			c.save();
			traced(() => c.clip(path(HEAD)));
			paint();
			c.restore();
		},
	});
	c.restore();
}
