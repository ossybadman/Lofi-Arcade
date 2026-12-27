/** This close to its goal, and this slow, it stops there. Otherwise it would swing on for a long time, too little to see. */
const [CLOSE, SLOW] = [0.0005, 0.02];

/** A number that goes after another one like a weight on a spring: quickly, a little too far, and back. */
export class Spring {
	private speed = 0;

	/** `pull` is how hard it goes after its goal, and `drag` is what slows it down. With less drag it swings longer. */
	constructor(
		public at = 0,
		private pull = 120,
		private drag = 15,
	) {}

	/** dt seconds on, toward the goal. Long steps are cut into short ones, so it swings the same on every screen. */
	to(goal: number, dt: number) {
		const steps = Math.max(1, Math.ceil(dt * 240));
		const step = dt / steps;
		for (let i = 0; i < steps; i++) {
			this.speed += ((goal - this.at) * this.pull - this.speed * this.drag) * step;
			this.at += this.speed * step;
		}
		if (Math.abs(goal - this.at) < CLOSE && Math.abs(this.speed) < SLOW) [this.at, this.speed] = [goal, 0];
		return this.at;
	}
}
