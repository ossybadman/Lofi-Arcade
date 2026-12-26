/** A stand in canvas. It remembers what is drawn on it, and how far right and down its shapes reach, in its own pixels. */
export class Paper {
	width = 0;
	height = 0;
	right = 0;
	bottom = 0;
	/** pictures drawn on it: what, and the size it was given */
	pictures: [what: unknown, w: number, h: number][] = [];
	/** words written on it */
	words: string[] = [];
	/** plain boxes filled on it: their color and top edge */
	boxes: [color: unknown, y: number][] = [];

	getContext() {
		let at = { scale: 1, x: 0, y: 0 };
		const kept: (typeof at)[] = [];
		const style: Record<string, unknown> = {};
		const methods: Record<string, (...n: never[]) => unknown> = {
			getTransform: () => ({ a: 2 }),
			save: () => kept.push({ ...at }),
			restore: () => (at = kept.pop() ?? at),
			scale: (s: number) => (at.scale *= s),
			translate: (x: number, y: number) => Object.assign(at, { x: at.x + x * at.scale, y: at.y + y * at.scale }),
			// the corners of a rounded box
			arcTo: (x1: number, y1: number, x2: number, y2: number) => {
				this.right = Math.max(this.right, at.x + Math.max(x1, x2) * at.scale);
				this.bottom = Math.max(this.bottom, at.y + Math.max(y1, y2) * at.scale);
			},
			drawImage: (what: unknown, _x: number, _y: number, w: number, h: number) => this.pictures.push([what, w, h]),
			fillText: (word: string) => this.words.push(word),
			fillRect: (_x: number, y: number) => this.boxes.push([style.fillStyle, y]),
		};
		const context: object = new Proxy({}, {
			get: (_, name) => methods[String(name)] ?? (() => context),
			set: (_, name, value) => {
				style[String(name)] = value;
				return true;
			},
		});
		return context;
	}
}

/** The few parts of a browser the games draw with. */
export function standInBrowser() {
	Object.assign(globalThis, { document: { createElement: () => new Paper() }, Path2D: class { moveTo() {} lineTo() {} closePath() {} }, DOMMatrix: class { translateSelf() {} }, Image: class {} });
}
