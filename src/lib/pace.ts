/** How much longer or shorter than usual a frame may be and still count as a usual one. */
const ODD = 0.3;
/** After this many frames in a row that are not usual, they are the usual ones: another screen, or a phone that saves power. */
const NEW = 4;
/** A long stall, such as a hidden page, is cut to this, so nothing jumps far. */
const LONGEST = 0.05;

/**
 * How much time the games get for each frame. Phones say it with a millisecond or two too much or too little, which shows as a
 * stutter. So steady frames all get about the same, and what that leaves over is made up for bit by bit. A frame that is really
 * longer keeps its own length and changes nothing else. So the games always keep real time, also when a phone drops frames.
 */
export class Pace {
	private usual = 1 / 60;
	/** how many frames in a row were not usual */
	private odd = 0;
	/** real time that the games have not had yet */
	private behind = 0;

	/** `since` is how long ago the last frame was, in seconds. */
	next(since: number) {
		const real = Math.max(0, Math.min(LONGEST, since));
		if (Math.abs(real - this.usual) > this.usual * ODD) {
			if (++this.odd >= NEW) this.usual = real;
			return real;
		}
		this.odd = 0;
		this.usual += (real - this.usual) * 0.1;
		this.behind += real;
		const given = this.usual + (this.behind - this.usual) * 0.1;
		this.behind -= given;
		return given;
	}
}
