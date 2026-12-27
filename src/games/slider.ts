/**
 * Lofi in Slippery Slope. He leans into a slide and comes upright again after it. At the door he shows the coin he picked: it
 * grows in his hand, and his arm carries it up beside his head, slowly at first and softly to a stop. His other hand goes to
 * his hip.
 */
import { clamp, ell, reduceMotion } from './draw';
import { drawFigure, FIST, stance, type XY } from './lofi-figure';
import { Spring } from './spring';
import { drawSuiCoin } from './sui-coin';

/** How big he is: small enough that on the top row his head stays inside the board's frame. */
const SIZE = 0.42;
/** How far he leans into a slide to the side. */
const LEAN = 0.25;
/** How big the coin is in his hand, and when his arm goes up with it and when it is there, in seconds after his slide. */
const COIN = 9;
const [LIFTS, LIFTED] = [0.1, 0.85];
/** The spot on his hanging arm where the coin is when he holds it by its edge. */
const EDGE: XY = [-18, FIST[1] + 23];

/** From 0 to 1 while the time goes from a to b: slow at first, then faster, and softly to a stop. */
const ease = (a: number, b: number, time: number) => {
	const k = clamp((time - a) / (b - a), 0, 1);
	return k * k * k * (k * (k * 6 - 15) + 10);
};

export class Slider {
	private lean = new Spring(0, 420, 36);

	/** `way` is where he slides: -1 is left, 1 is right, and 0 is up, down or nowhere. */
	step(dt: number, way: number) {
		this.lean.to(way * LEAN, dt);
	}

	/** With his feet at (x, y). `side` is which way he looks, and `since` how long he is at the door, or null when he is not. */
	draw(c: CanvasRenderingContext2D, x: number, y: number, { side, since, t }: { side: number; since: number | null; t: number }) {
		const time = since ?? 0;
		const up = ease(LIFTS, LIFTED, time);
		const grown = (ease(0, 0.3, time) + ease(0.2, 0.75, time)) / 2;
		const dip = 0.3 * (ease(0, 0.25, time) - ease(0.25, 0.75, time));
		const sway = reduceMotion ? 0 : 0.035 * Math.sin((time - LIFTED) * 4) * ease(LIFTED, LIFTED + 0.4, time);
		const [shows, rests] = [{ lift: 2.35 * up + sway, bend: 0.2 * up }, { lift: 0.62 * up, bend: -1.35 * up }];
		c.fillStyle = 'rgba(20,45,90,.22)';
		ell(c, x, y, 28 * SIZE, 6.5 * SIZE);
		let coin: XY = [0, 0];
		drawFigure(c, x, y, SIZE, {
			joints: stance({ crouch: dip, lean: this.lean.at - 0.07 * up * side, torso: 0.03 * up * side }),
			arms: side > 0 ? [rests, shows] : [shows, rests],
			way: side,
			head: -0.16 * up * side,
			t,
			under: (g, arm) => {
				coin = arm(side > 0 ? 1 : 0, [FIST[0] + (EDGE[0] - FIST[0]) * up, FIST[1] + (EDGE[1] - FIST[1]) * up]);
				drawRays(g, coin, ease(LIFTED - 0.15, LIFTED + 0.25, time), t);
			},
		});
		if (grown > 0.02) drawSuiCoin(c, x + coin[0] * SIZE, y + coin[1] * SIZE, COIN * grown, t);
	}
}

/** Light around the coin he holds up, in his own units. */
function drawRays(c: CanvasRenderingContext2D, [x, y]: XY, light: number, t: number) {
	if (!light) return;
	c.save();
	c.translate(x, y);
	c.rotate(reduceMotion ? 0 : t * 0.7);
	c.fillStyle = `rgba(255,236,160,${(0.85 * light).toFixed(3)})`;
	for (let i = 0; i < 10; i++) {
		c.rotate(Math.PI / 5);
		c.beginPath();
		c.moveTo(-3.6, -24);
		c.lineTo(0, i % 2 ? -31 : -36);
		c.lineTo(3.6, -24);
		c.fill();
	}
	c.restore();
}
