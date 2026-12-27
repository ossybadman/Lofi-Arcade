/** Lofi in Slippery Slope. He leans into a slide and comes upright again after it, and after a win he holds a Sui coin over his head. */
import { ell } from './draw';
import { drawLofi, hop } from './lofi';
import { drawFigure, stance } from './lofi-figure';
import { Spring } from './spring';

/** How big he is: small enough that on the top row his head stays inside the board's frame. */
const SIZE = 0.42;
/** How far he leans into a slide to the side. */
const LEAN = 0.25;
const DOWN = { lift: 0, bend: 0 };

export class Slider {
	private lean = new Spring(0, 420, 36);

	/** `way` is where he slides: -1 is left, 1 is right, and 0 is up, down or nowhere. */
	step(dt: number, way: number) {
		this.lean.to(way * LEAN, dt);
	}

	/** With his feet at (x, y). `side` is which way he looks, and `cheer` goes from 1 to 0 while he has the coin. */
	draw(c: CanvasRenderingContext2D, x: number, y: number, { side, cheer, t }: { side: number; cheer: number; t: number }) {
		if (cheer > 0) {
			drawLofi(c, x, y, SIZE, { pose: 'coin', side, up: hop(cheer) * SIZE, t });
			return;
		}
		c.fillStyle = 'rgba(20,45,90,.22)';
		ell(c, x, y, 28 * SIZE, 6.5 * SIZE);
		drawFigure(c, x, y, SIZE, { joints: stance({ lean: this.lean.at }), arms: [DOWN, DOWN], way: side, t });
	}
}
