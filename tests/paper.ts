type Loop = [x: number, y: number][];
/** Nothing shows outside of it: left, right, top, bottom. */
type Room = readonly [number, number, number, number];
type Pen = { loops: Loop[]; room: Room };

/** A stand in canvas. It remembers what is drawn on it, and how far right and down its shapes reach, in its own pixels. */
export class Paper {
	width = 0;
	height = 0;
	right = 0;
	bottom = 0;
	/** pictures drawn on it: what, the size it was given, and how see through */
	pictures: [what: unknown, w: number, h: number, alpha: unknown][] = [];
	/** how many shapes lie under each picture */
	beneath: number[] = [];
	/** where each picture is put, in its own order: left, top, width and height */
	placed: [x: number, y: number, w: number, h: number][] = [];
	/** words written on it */
	words: string[] = [];
	/** plain boxes filled on it: their color and top edge */
	boxes: [color: unknown, y: number][] = [];
	/** every color picked to fill with */
	colors: unknown[] = [];
	/** every color put into a gradient, in order */
	stops: string[] = [];
	/** lines filled on it: what they were made from, their scale (below 0 in a mirror), how far down they are, and how many boxes lie under them */
	lines: [from: string, scale: number, y: number, under: number][] = [];
	/** the same lines, each with the whole transform it was filled with, and its color */
	stamps: [from: string, by: number[], color: unknown][] = [];
	/** lines drawn on it with a pen: what they were made from, how wide, how many filled lines lie under them, and their color */
	strokes: [from: string, width: number, under: number, color: unknown][] = [];
	/** the ovals on it: their middle, and how far they reach to the side and up */
	ovals: [x: number, y: number, rx: number, ry: number][] = [];
	/** the round ones among them, turned and moved as on a real one: their middle and how big they are */
	dots: [x: number, y: number, r: number][] = [];
	/** straight lines on it, from where to where */
	straight: [x0: number, y0: number, x1: number, y1: number][] = [];
	/** the corners of every path that was filled or drawn, for paths made point by point */
	traced: [x: number, y: number][][] = [];
	/** shapes filled on it point by point, in the order they are painted: their color and closed lines, turned and moved as on a real one, how many filled lines lie under them, the room they were kept in, and how well one sees them */
	shapes: { color: unknown; loops: Loop[]; under: number; room: Room; alpha: number }[] = [];
	/** what was cut out of it for a while: the line, by which rule, and how many shapes were there before */
	clips: [from: string, rule: unknown, before: number][] = [];
	/** the same for lines drawn with a pen: how wide, and how many shapes lie under them */
	pens: { color: unknown; width: number; loops: Loop[]; under: number; room: Room; alpha: number }[] = [];
	/** grain laid on it: from which tile, where the corner of that tile is on the screen, how it is blended in, and the corners of the shape it is laid on */
	laid: { tile: Paper; x: number; y: number; blend: unknown; corners: [x: number, y: number][] }[] = [];
	/** what was put on it pixel by pixel */
	image: { width: number; height: number; data: Uint8ClampedArray } | null = null;

	toDataURL() {
		return `data:image/png;base64,${this.width}x${this.height}`;
	}

	/** How far everything drawn point by point reaches: left, right, top and bottom. What was cut out of it does not count. */
	reach() {
		const all: number[][] = [];
		for (const { loops, room, width = 0 } of [...this.shapes, ...this.pens] as (Pen & { width?: number })[])
			for (const [x, y] of loops.flat()) all.push([-1, 1].map((m) => Math.min(room[1], Math.max(room[0], x + (m * width) / 2))).concat([-1, 1].map((m) => Math.min(room[3], Math.max(room[2], y + (m * width) / 2)))));
		return [0, 1, 2, 3].map((i) => all.reduce((most, one) => (i % 2 ? Math.max(most, one[i]) : Math.min(most, one[i])), i % 2 ? -Infinity : Infinity));
	}

	getContext() {
		let at = { scale: 1, x: 0, y: 0 };
		const kept: (typeof at)[] = [];
		const style: Record<string, unknown> = { globalAlpha: 1 };
		const alphas: unknown[] = [];
		let pen = [0, 0];
		// the whole transform, for paths made point by point: a point (x, y) goes to (ax + cy + e, bx + dy + f)
		let m = [1, 0, 0, 1, 0, 0];
		const before: (typeof m)[] = [];
		const then = ([a, b, c, d, e, f]: number[]) => (m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]);
		let loops: Loop[] = [];
		let room: Room = [-Infinity, Infinity, -Infinity, Infinity];
		const rooms: Room[] = [];
		let last = [0, 0];
		const go = (x: number, y: number, fresh = false) => {
			if (fresh || !loops.length) loops.push([]);
			loops.at(-1)!.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
			last = [x, y];
		};
		const curve = (...by: number[][]) => {
			const from = [last, ...by];
			for (let i = 1; i <= 8; i++) {
				let row = from;
				while (row.length > 1) row = row.slice(1).map(([x, y], j) => [row[j][0] + ((x - row[j][0]) * i) / 8, row[j][1] + ((y - row[j][1]) * i) / 8]);
				go(row[0][0], row[0][1]);
			}
		};
		const methods: Record<string, (...n: never[]) => unknown> = {
			getTransform: () => ({ a: 2 * at.scale, b: 0, c: 0, d: 2 * Math.abs(at.scale), e: 2 * at.x, f: 2 * at.y }),
			createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
			putImageData: (image: Paper['image']) => (this.image = image),
			createPattern: (tile: unknown, how: string) => {
				const pattern = { tile, how, at: {}, setTransform: (to: object) => (pattern.at = to) };
				return pattern;
			},
			save: () => kept.push({ ...at }) && before.push(m) && rooms.push(room) && alphas.push(style.globalAlpha),
			restore: () => ((at = kept.pop() ?? at), (m = before.pop() ?? m), (room = rooms.pop() ?? room), (style.globalAlpha = alphas.pop() ?? style.globalAlpha)),
			scale: (s: number, sy = s) => ((at.scale *= s), then([s, 0, 0, sy, 0, 0])),
			translate: (x: number, y: number) => Object.assign(at, { x: at.x + x * at.scale, y: at.y + y * at.scale }) && then([1, 0, 0, 1, x, y]),
			rotate: (a: number) => then([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]),
			transform: (...by: number[]) => then(by),
			beginPath: () => (loops = []),
			bezierCurveTo: (a: number, b: number, c: number, d: number, x: number, y: number) => curve([a, b], [c, d], [x, y]),
			quadraticCurveTo: (a: number, b: number, x: number, y: number) => curve([a, b], [x, y]),
			// the corners of a rounded box
			arcTo: (x1: number, y1: number, x2: number, y2: number) => {
				this.right = Math.max(this.right, at.x + Math.max(x1, x2) * at.scale);
				this.bottom = Math.max(this.bottom, at.y + Math.max(y1, y2) * at.scale);
			},
			drawImage: (what: unknown, x: number, y: number, w: number, h: number) => this.pictures.push([what, w, h, style.globalAlpha]) && this.beneath.push(this.shapes.length) && this.placed.push([at.x + x * at.scale, at.y + y * Math.abs(at.scale), w * Math.abs(at.scale), h * Math.abs(at.scale)]),
			fillText: (word: string) => this.words.push(word),
			addColorStop: (_at: number, color: string) => this.stops.push(color),
			fillRect: (_x: number, y: number) => this.boxes.push([style.fillStyle, y]),
			fill: (path?: { from?: string; corners?: [number, number][] }) => {
				const grain = style.fillStyle as { how?: string; tile: Paper; at: { e: number; f: number } } | undefined;
				if (grain?.how === 'repeat') this.laid.push({ tile: grain.tile, x: 2 * (at.x + grain.at.e * at.scale), y: 2 * (at.y + grain.at.f * Math.abs(at.scale)), blend: style.globalCompositeOperation, corners: (path?.corners ?? []).map(([x, y]) => [at.x + x * at.scale, at.y + y * Math.abs(at.scale)]) });
				if (path?.from) this.lines.push([path.from, at.scale, at.y, this.boxes.length]) && this.stamps.push([path.from, m, style.fillStyle]);
				if (path?.corners?.length) this.traced.push(path.corners.map(([x, y]) => [at.x + x * at.scale, at.y + y * Math.abs(at.scale)]));
				if (!path?.corners && loops.length) this.shapes.push({ color: style.fillStyle, loops: [...loops], under: this.lines.length, room, alpha: Number(style.globalAlpha) });
			},
			stroke: (path?: { from?: string }) => {
				if (path?.from) this.strokes.push([path.from, Number(style.lineWidth) * Math.abs(at.scale), this.lines.length, style.strokeStyle]);
				if (!path && loops.length) this.pens.push({ color: style.strokeStyle, width: Number(style.lineWidth) * Math.hypot(m[0], m[1]), loops: [...loops], under: this.shapes.length, room, alpha: Number(style.globalAlpha) });
			},
			clip: (path?: { from?: string }, rule?: string) => {
				if (path?.from) this.clips.push([path.from, rule, this.shapes.length]);
				const [xs, ys] = [0, 1].map((i) => loops.flat().map((p) => p[i]));
				if (!path && xs.length) room = [Math.max(room[0], Math.min(...xs)), Math.min(room[1], Math.max(...xs)), Math.max(room[2], Math.min(...ys)), Math.min(room[3], Math.max(...ys))];
			},
			ellipse: (x: number, y: number, rx: number, ry: number) => {
				this.ovals.push([at.x + x * at.scale, at.y + y * Math.abs(at.scale), rx * Math.abs(at.scale), ry * Math.abs(at.scale)]);
				if (rx === ry) this.dots.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], rx * Math.hypot(m[0], m[1])]);
			},
			moveTo: (x: number, y: number) => (go(x, y, true), (pen = [x, y])),
			lineTo: (x: number, y: number) => (go(x, y), this.straight.push([pen[0], pen[1], x, y]) && (pen = [x, y])),
		};
		const context: object = new Proxy({}, {
			get: (_, name) => (name === 'globalAlpha' ? style.globalAlpha : (methods[String(name)] ?? (() => context))),
			set: (_, name, value) => {
				// a real one ignores such a number and goes on as see through as before
				if (name === 'globalAlpha' && !(value >= 0 && value <= 1)) throw new Error(`globalAlpha ${value}`);
				style[String(name)] = value;
				if (name === 'fillStyle') this.colors.push(value);
				return true;
			},
		});
		return context;
	}
}

/** The few parts of a browser the games draw with. */
export function standInBrowser() {
	Object.assign(globalThis, { document: { createElement: () => new Paper() }, Path2D: class { corners: [number, number][] = []; constructor(public from?: string) {} moveTo(x: number, y: number) { this.corners.push([x, y]); } lineTo(x: number, y: number) { this.corners.push([x, y]); } rect(x: number, y: number, w: number, h: number) { this.corners.push([x, y], [x + w, y], [x + w, y + h], [x, y + h]); } ellipse() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} }, Image: class {} });
}
