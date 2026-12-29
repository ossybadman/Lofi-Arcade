/** Lofi in Slippery Slope: how he slides, and how he holds himself. After a win he holds a Sui coin over his head. */
import { ell } from './draw';
import { drawLofi, hop } from './lofi';
import { drawFigure, stance, type Arm } from './lofi-figure';
import { Spring } from './spring';

/** How fast he slides, in points a second. */
const FAST = 700;
/** How long he takes to get that fast, and to come to rest again, in seconds. */
const [SETS_OFF, SETTLES] = [0.14, 0.17];

/** From 0 to 1 without a jolt at either end, and how far that takes him: half as far as at full speed. */
const swell = (u: number) => u * u * (3 - 2 * u);
const comes = (u: number) => u * u * u * (1 - u / 2);

/** One slide of `far` points. He sets off softly, goes on evenly and comes to rest softly. On a short way he never gets as fast. */
export class Slide {
	/** how much there is of his full speed, and of the time he takes to reach it */
	private part: number;
	/** how long it takes, in seconds */
	readonly time: number;

	constructor(private far: number) {
		const both = SETS_OFF + SETTLES;
		this.part = Math.min(1, Math.sqrt(far / ((FAST * both) / 2)));
		this.time = far / (FAST * this.part) + (this.part * both) / 2;
	}

	/** How far he has come after t seconds. */
	at(t: number) {
		const { far, part, time } = this;
		const [off, rest, fast] = [SETS_OFF * part, SETTLES * part, FAST * part];
		if (t >= time) return far;
		if (t < off) return fast * off * comes(t / off);
		if (time - t < rest) return far - fast * rest * comes((time - t) / rest);
		return fast * (t - off / 2);
	}

	/** How fast he is then: 1 is his full speed. */
	pace(t: number) {
		const { part, time } = this;
		return part * swell(Math.max(0, Math.min(1, t / (SETS_OFF * part), (time - t) / (SETTLES * part))));
	}
}

/** How big he is: small enough that on the top row his head stays inside the board's frame. */
const SIZE = 0.42;
/** At full speed: how far he leans to the side he slides to, how far down he is in his knees, and how high his arms are. */
const [LEAN, LOW, ARMS] = [0.24, 0.5, 0.62];
/** The same up and down the board: he bends forward on his way to us, and leans back a little on his way up. */
const [FORWARD, BACK] = [0.5, 0.16];
/** His body goes after his feet like this, and sways once when they stop. */
const [PULL, DRAG] = [250, 19];

export class Slider {
	private lean = new Spring(0, PULL, DRAG);
	private bow = new Spring(0, PULL, DRAG);
	private low = new Spring(0, PULL, DRAG);
	private out = new Spring(0, PULL, DRAG);

	/** `dx` and `dy` are the way he slides, and `pace` is how fast: 0 when he stands, 1 at full speed. */
	step(dt: number, [dx, dy]: readonly [number, number], pace: number) {
		this.lean.to(dx * LEAN * pace, dt);
		this.bow.to((dy > 0 ? FORWARD : dy * BACK) * Math.abs(dy) * pace, dt);
		this.low.to(LOW * pace, dt);
		this.out.to(ARMS * pace, dt);
	}

	joints() {
		return stance({ lean: this.lean.at, bow: this.bow.at, crouch: Math.max(0, this.low.at) });
	}

	/** Both a little out to the side, for his balance. */
	arms(): [Arm, Arm] {
		const lift = Math.max(0, this.out.at);
		return [{ lift, bend: lift * 0.5 }, { lift, bend: lift * 0.5 }];
	}

	/** With his feet at (x, y). `side` is which way he looks, and `cheer` goes from 1 to 0 while he has the coin. */
	draw(c: CanvasRenderingContext2D, x: number, y: number, { side, cheer, t }: { side: number; cheer: number; t: number }) {
		if (cheer > 0) {
			drawLofi(c, x, y, SIZE, { pose: 'coin', side, up: hop(cheer) * SIZE, t });
			return;
		}
		c.fillStyle = 'rgba(20,45,90,.22)';
		ell(c, x, y, 28 * SIZE, 6.5 * SIZE);
		drawFigure(c, x, y, SIZE, { joints: this.joints(), arms: this.arms(), way: side, t });
	}
}
