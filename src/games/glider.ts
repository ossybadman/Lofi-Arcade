/**
 * Lofi under his canopy in Blizzard Glide. Both hands hold on to its lines, and the rest of him answers to the flight in its
 * own time: he pulls himself up and tucks his knees to climb, hangs long when he is let go, and his legs stream behind him in
 * a dive and swing back under him after it.
 */
import { drawCanopy } from './canopy';
import { reduceMotion } from './draw';
import { drawFigure, hanging, HOLD } from './lofi-figure';
import { Spring } from './spring';

/** Lofi's drawing scale in the cave, and how far under the middle of the flight his feet are when he hangs straight down. */
const LOFI_SCALE = 0.5;
const FEET = 21;
/** Where he holds the lines: his left hand and his right hand. */
const HANDS = [-1, 1].map((side) => [-HOLD[0] * side * LOFI_SCALE, FEET + HOLD[1] * LOFI_SCALE] as const);

export class Glider {
	/** how far he and his canopy tip: above 0 they dive */
	private tilt = 0;
	/** how far his body, his legs and his knees swing behind his hands, seen from the side of the cave */
	private body = new Spring(0.1, 60, 7);
	private legs = new Spring(0.1, 48, 5);
	private knees = new Spring(0.15, 70, 8);
	private tuck = new Spring(0, 95, 12);
	private sink = new Spring(0, 140, 14);
	private head = new Spring(0, 60, 9);

	/** `dives` goes from -1 in a full climb to 1 in a full dive, and `climbs` is true while the player holds on. */
	step(dt: number, { dives, climbs, t }: { dives: number; climbs: boolean; t: number }) {
		this.tilt = 0.45 * dives;
		const [down, up] = [Math.max(0, dives), Math.max(0, -dives)];
		const sway = reduceMotion ? 0 : Math.sin(t * 2.3) * 0.035;
		this.body.to(0.08 + 0.3 * down + sway, dt);
		this.legs.to(this.body.at + 0.06 + 0.4 * down - 0.05 * up, dt);
		this.knees.to(0.12 + 0.3 * down + (climbs ? 0.3 : 0), dt);
		this.tuck.to(climbs ? 0.6 : 0, dt);
		this.sink.to(climbs ? -5 : 1, dt);
		// he looks where he flies: down in a dive, up in a climb
		this.head.to(0.2 * down - 0.25 * up - 0.5 * this.body.at, dt);
	}

	/** In the middle of the flight at (x, y): his canopy with its lines, or him. */
	private hang(c: CanvasRenderingContext2D, x: number, y: number, paint: () => void) {
		c.save();
		c.translate(x, y);
		c.rotate(this.tilt);
		paint();
		c.restore();
	}
	drawCanopy(c: CanvasRenderingContext2D, x: number, y: number) {
		this.hang(c, x, y, () => drawCanopy(c, -58, 0.86, HANDS));
	}
	drawLofi(c: CanvasRenderingContext2D, x: number, y: number, t: number) {
		// he hangs from the lines, so he swings by how far they do not take him along
		const back = this.body.at - this.tilt;
		const legs = this.legs.at - this.body.at;
		const look = hanging({ back: back * 0.75, torso: back * 0.25, legs, knee: this.knees.at, tuck: Math.max(0, this.tuck.at), sink: Math.min(1, this.sink.at) });
		this.hang(c, x, y, () => drawFigure(c, 0, FEET, LOFI_SCALE, { ...look, head: this.head.at, t }));
	}
}
