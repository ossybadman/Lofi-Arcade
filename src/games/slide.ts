import { COLORS, drawLofi, drawTexts, ell, label, rand, rrect, updateTexts, type FloatText } from './draw';
import { H, W, type Game, type GameHost, type GameState } from './types';

type Cell = 'ice' | 'rock' | 'exit';
type Dir = 'up' | 'down' | 'left' | 'right';

interface Puzzle {
	grid: Cell[][];
	sx: number;
	sy: number;
	par: number;
	flakes: Set<number>;
}

interface Pt {
	px: number;
	py: number;
}

const GC = 7;
const GR = 9;
const CELL = 44;
const GX = (W - GC * CELL) / 2;
const GY = 96;
export const SLIDE_ROUND_S = 90;
const DIRS: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function slideFrom(grid: Cell[][], x: number, y: number, dx: number, dy: number) {
	const path: [number, number][] = [];
	for (;;) {
		const nx = x + dx;
		const ny = y + dy;
		if (nx < 0 || ny < 0 || nx >= GC || ny >= GR || grid[ny][nx] === 'rock') break;
		x = nx;
		y = ny;
		path.push([x, y]);
		if (grid[y][x] === 'exit') break;
	}
	return { x, y, path };
}

/** Fewest slides from (sx, sy) to the exit, or -1 if there is no way out. */
export function solvePuzzle(grid: Cell[][], sx: number, sy: number) {
	const key = (x: number, y: number) => y * GC + x;
	const seen = new Map<number, number>([[key(sx, sy), 0]]);
	const queue: [number, number][] = [[sx, sy]];
	while (queue.length) {
		const [x, y] = queue.shift()!;
		const d = seen.get(key(x, y))!;
		if (grid[y][x] === 'exit') return d;
		for (const [dx, dy] of Object.values(DIRS)) {
			const r = slideFrom(grid, x, y, dx, dy);
			if (!r.path.length || seen.has(key(r.x, r.y))) continue;
			seen.set(key(r.x, r.y), d + 1);
			queue.push([r.x, r.y]);
		}
	}
	return -1;
}

function addFlakes(p: Omit<Puzzle, 'flakes'>): Puzzle {
	const flakes = new Set<number>();
	for (let i = 0; i < 40 && flakes.size < 2; i++) {
		const x = Math.floor(rand(0, GC));
		const y = Math.floor(rand(0, GR));
		if (p.grid[y][x] === 'ice' && !(x === p.sx && y === p.sy)) flakes.add(y * GC + x);
	}
	return { ...p, flakes };
}

/** A random solvable puzzle. Higher levels need more moves. */
export function makePuzzle(level: number): Puzzle {
	const want = Math.min(7, 3 + Math.floor(level / 2));
	let fallback: Omit<Puzzle, 'flakes'> | null = null;
	for (let tries = 0; tries < 800; tries++) {
		const grid: Cell[][] = Array.from({ length: GR }, () => Array<Cell>(GC).fill('ice'));
		const density = 0.17 + Math.min(0.06, level * 0.006);
		for (let y = 0; y < GR; y++) for (let x = 0; x < GC; x++) if (Math.random() < density) grid[y][x] = 'rock';
		grid[Math.floor(rand(0, 3))][Math.floor(rand(0, GC))] = 'exit';
		const sx = Math.floor(rand(0, GC));
		const sy = GR - 1 - Math.floor(rand(0, 2));
		if (grid[sy][sx] !== 'ice') continue;
		const par = solvePuzzle(grid, sx, sy);
		if (par < 0) continue;
		const cand = { grid, sx, sy, par };
		if (par >= want && par <= want + 1) return addFlakes(cand);
		if (par >= 2 && (!fallback || Math.abs(par - want) < Math.abs(fallback.par - want))) fallback = cand;
	}
	if (fallback) return addFlakes(fallback);
	// Always-solvable last resort: an empty board with the exit straight above the start.
	const grid: Cell[][] = Array.from({ length: GR }, () => Array<Cell>(GC).fill('ice'));
	grid[0][3] = 'exit';
	return addFlakes({ grid, sx: 3, sy: GR - 1, par: 1 });
}

const cellXY = (x: number, y: number): Pt => ({ px: GX + x * CELL + CELL / 2, py: GY + y * CELL + CELL / 2 });

export class SlipperySlope implements Game {
	readonly id = 'slide' as const;
	state: GameState = 'idle';

	private vw = W;
	private vh = H;

	private t = 0;
	private score = 0;
	private solved = 0;
	private parHits = 0;
	private flakesGot = 0;
	private level = 0;
	private texts: FloatText[] = [];
	private p!: Puzzle;
	private x = 0;
	private y = 0;
	private moves = 0;
	private got = new Set<number>();
	private trail: { from: Pt; to: Pt }[] = [];
	private anim: { from: Pt; to: Pt; u: number; dur: number; path: [number, number][]; dir: Dir } | null = null;
	private winT = 0;
	private down: { x: number; y: number } | null = null;
	private restartBox = { x: W / 2 - 50, y: GY + GR * CELL + 22, w: 100, h: 32 };

	constructor(private host: GameHost) {
		this.reset();
	}

	resize(w: number, h: number) {
		this.vw = w;
		this.vh = h;
	}

	/** The board is laid out in a W by H frame, centred in the window. */
	private offset() {
		return { ox: (this.vw - W) / 2, oy: (this.vh - H) / 2 };
	}

	reset() {
		this.t = 0;
		this.score = 0;
		this.solved = 0;
		this.parHits = 0;
		this.flakesGot = 0;
		this.level = 0;
		this.texts = [];
		this.down = null;
		this.load(makePuzzle(0));
	}

	start() {
		this.reset();
		this.state = 'play';
	}

	private load(p: Puzzle) {
		this.p = p;
		this.x = p.sx;
		this.y = p.sy;
		this.moves = 0;
		this.got = new Set();
		this.trail = [];
		this.anim = null;
		this.winT = 0;
	}

	private restart() {
		if (this.state !== 'play' || this.winT) return;
		this.load(this.p);
		this.host.sfx.click();
	}

	private text(txt: string, x: number, y: number, col: string, size = 18) {
		this.texts.push({ txt, x, y, col, size, life: 1 });
	}

	private move(dir: Dir) {
		if (this.state !== 'play' || this.anim || this.winT) return;
		const [dx, dy] = DIRS[dir];
		const r = slideFrom(this.p.grid, this.x, this.y, dx, dy);
		if (!r.path.length) {
			this.host.sfx.land();
			return;
		}
		this.moves++;
		const from = cellXY(this.x, this.y);
		const to = cellXY(r.x, r.y);
		this.anim = { from, to, u: 0, dur: Math.max(0.08, r.path.length * 0.07), path: r.path, dir };
		this.trail.push({ from, to });
		this.x = r.x;
		this.y = r.y;
		this.host.sfx.whoosh();
	}

	private left() {
		return Math.max(0, SLIDE_ROUND_S - this.t);
	}

	update(dt: number) {
		if (this.state !== 'play') return;
		this.t += dt;
		if (this.left() <= 0) {
			this.finish();
			return;
		}
		if (this.anim) {
			const a = this.anim;
			a.u = Math.min(1, a.u + dt / a.dur);
			const cx = a.from.px + (a.to.px - a.from.px) * a.u;
			const cy = a.from.py + (a.to.py - a.from.py) * a.u;
			for (const [x, y] of a.path) {
				const k = y * GC + x;
				const c = cellXY(x, y);
				if (this.p.flakes.has(k) && !this.got.has(k) && Math.hypot(c.px - cx, c.py - cy) < 20) {
					this.got.add(k);
					this.flakesGot++;
					this.score += 1;
					this.text('+1', c.px, c.py - 20, COLORS.gold, 15);
					this.host.sfx.flake();
				}
			}
			if (a.u >= 1) {
				this.anim = null;
				if (this.p.grid[this.y][this.x] === 'exit') this.win();
				else this.host.sfx.land();
			}
		}
		if (this.winT > 0) {
			this.winT -= dt;
			if (this.winT <= 0) {
				this.winT = 0;
				this.level++;
				this.load(makePuzzle(this.level));
			}
		}
		this.texts = updateTexts(this.texts, dt);
	}

	private win() {
		this.solved++;
		let pts = 3;
		const c = cellXY(this.x, this.y);
		if (this.moves <= this.p.par) {
			pts += 2;
			this.parHits++;
			this.text('Par! +5', c.px, c.py - 30, COLORS.gold, 20);
			this.host.sfx.perfect(3);
		} else {
			this.text('+3', c.px, c.py - 30, COLORS.snow, 20);
			this.host.sfx.perfect(0);
		}
		this.score += pts;
		this.winT = 0.7;
	}

	private finish() {
		this.state = 'over';
		this.host.onOver({
			game: this.id,
			score: this.score,
			durationMs: Math.round(this.t * 1000),
			headline: "Time's up!",
			stats: [
				{ label: 'Puzzles', value: String(this.solved) },
				{ label: 'At par', value: String(this.parHits) },
				{ label: 'Flakes', value: String(this.flakesGot) },
				{ label: 'Reached', value: `Puzzle ${this.level + 1}` },
			],
		});
	}

	// ---------- input ----------
	pointerDown(x: number, y: number) {
		const { ox, oy } = this.offset();
		this.down = { x: x - ox, y: y - oy };
	}
	pointerMove() {}
	pointerUp(x?: number, y?: number) {
		const d = this.down;
		this.down = null;
		if (!d || x === undefined || y === undefined) return;
		const { ox, oy } = this.offset();
		x -= ox;
		y -= oy;
		const b = this.restartBox;
		if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
			this.restart();
			return;
		}
		let dx = x - d.x;
		let dy = y - d.y;
		if (Math.hypot(dx, dy) < 24) {
			const p = cellXY(this.x, this.y);
			dx = x - p.px;
			dy = y - p.py;
			if (Math.hypot(dx, dy) < 14) return;
		}
		this.move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
	}
	keyDown(key: string) {
		const map: Record<string, Dir> = {
			ArrowUp: 'up', w: 'up', W: 'up',
			ArrowDown: 'down', s: 'down', S: 'down',
			ArrowLeft: 'left', a: 'left', A: 'left',
			ArrowRight: 'right', d: 'right', D: 'right',
		};
		if (map[key]) {
			this.move(map[key]);
			return true;
		}
		if (key === 'r' || key === 'R') {
			this.restart();
			return true;
		}
		return false;
	}
	keyUp() {}
	releaseInput() {
		this.down = null;
	}

	// ---------- drawing ----------
	private drawFlake(c: CanvasRenderingContext2D, x: number, y: number, t: number) {
		c.save();
		c.translate(x, y);
		c.rotate(t * 2);
		c.lineCap = 'round';
		for (const [col, lw] of [
			['#9a6a0c', 5],
			[COLORS.gold, 3],
		] as const) {
			c.strokeStyle = col;
			c.lineWidth = lw;
			c.beginPath();
			for (let i = 0; i < 3; i++) {
				const a = (i * Math.PI) / 3;
				c.moveTo(Math.cos(a) * 9, Math.sin(a) * 9);
				c.lineTo(-Math.cos(a) * 9, -Math.sin(a) * 9);
			}
			c.stroke();
		}
		c.restore();
	}

	draw(c: CanvasRenderingContext2D, t: number) {
		const g = c.createLinearGradient(0, 0, 0, this.vh);
		g.addColorStop(0, '#0f2547');
		g.addColorStop(1, '#1d3f70');
		c.fillStyle = g;
		c.fillRect(0, 0, this.vw, this.vh);
		const { ox, oy } = this.offset();
		c.save();
		c.translate(ox, oy);

		c.fillStyle = '#7fb3e0';
		rrect(c, GX - 8, GY - 8, GC * CELL + 16, GR * CELL + 16, 14);
		c.fill();
		for (let y = 0; y < GR; y++) {
			for (let x = 0; x < GC; x++) {
				const px = GX + x * CELL;
				const py = GY + y * CELL;
				const cell = this.p.grid[y][x];
				c.fillStyle = (x + y) % 2 ? '#d8ecfb' : '#cde6f8';
				c.fillRect(px, py, CELL, CELL);
				c.strokeStyle = 'rgba(255,255,255,.7)';
				c.lineWidth = 1.5;
				c.beginPath();
				c.moveTo(px + 8, py + 12);
				c.lineTo(px + 18, py + 8);
				c.stroke();
				if (cell === 'rock') {
					const cx = px + CELL / 2;
					const cy = py + CELL / 2 + 3;
					c.fillStyle = 'rgba(20,40,70,.25)';
					ell(c, cx + 2, py + CELL - 8, 17, 5);
					c.fillStyle = '#7f8ba0';
					ell(c, cx, cy, 18, 15);
					c.strokeStyle = COLORS.outline;
					c.lineWidth = 2;
					c.beginPath();
					c.ellipse(cx, cy, 18, 15, 0, 0, Math.PI * 2);
					c.stroke();
					c.fillStyle = '#ffffff';
					ell(c, cx - 2, cy - 11, 12, 5);
				} else if (cell === 'exit') {
					const cx = px + CELL / 2;
					const cy = py + CELL / 2 + 4;
					c.fillStyle = `rgba(255,207,92,${0.25 + 0.15 * Math.sin(t * 4)})`;
					ell(c, cx, cy - 2, 22, 22);
					c.fillStyle = '#eef7ff';
					c.beginPath();
					c.arc(cx, cy, 19, Math.PI, 0);
					c.lineTo(cx + 19, cy + 14);
					c.lineTo(cx - 19, cy + 14);
					c.closePath();
					c.fill();
					c.fillStyle = COLORS.night;
					c.beginPath();
					c.arc(cx, cy + 2, 12, Math.PI, 0);
					c.lineTo(cx + 12, cy + 14);
					c.lineTo(cx - 12, cy + 14);
					c.closePath();
					c.fill();
					c.strokeStyle = COLORS.outline;
					c.lineWidth = 2;
					c.beginPath();
					c.arc(cx, cy, 19, Math.PI, 0);
					c.stroke();
				}
				const k = y * GC + x;
				if (this.p.flakes.has(k) && !this.got.has(k)) this.drawFlake(c, px + CELL / 2, py + CELL / 2, t);
			}
		}

		c.strokeStyle = 'rgba(98,140,200,.5)';
		c.lineWidth = 2;
		for (const s of this.trail) {
			const horizontal = s.from.py === s.to.py;
			for (const k of [-1, 1]) {
				const ox = horizontal ? 0 : 5 * k;
				const oy = horizontal ? 5 * k : 0;
				c.beginPath();
				c.moveTo(s.from.px + ox, s.from.py + 14 + oy);
				c.lineTo(s.to.px + ox, s.to.py + 14 + oy);
				c.stroke();
			}
		}

		let lx: number;
		let ly: number;
		if (this.anim) {
			const a = this.anim;
			lx = a.from.px + (a.to.px - a.from.px) * a.u;
			ly = a.from.py + (a.to.py - a.from.py) * a.u;
		} else {
			const p = cellXY(this.x, this.y);
			lx = p.px;
			ly = p.py;
		}
		const dir = this.anim?.dir;
		const hopUp = this.winT > 0 ? Math.sin(((0.7 - this.winT) / 0.7) * Math.PI) * 14 : 0;
		drawLofi(c, lx, ly + 18 - hopUp, 0.4, {
			t,
			lean: dir === 'left' ? -0.25 : dir === 'right' ? 0.25 : 0,
			arms: this.winT > 0 ? 1 : this.anim ? 0.5 : 0,
			flip: dir === 'left',
		});
		drawTexts(c, this.texts);

		const secs = Math.ceil(this.left());
		label(c, String(this.score), 26, 62, 26, COLORS.snow, 'left');
		label(c, `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, W / 2, 62, 22, secs <= 10 ? COLORS.ember : COLORS.ice);
		label(c, `Puzzle ${this.level + 1}`, W - 20, 52, 13, COLORS.ice, 'right');
		label(c, `Moves ${this.moves} / par ${this.p.par}`, W - 20, 72, 13, this.moves > this.p.par ? COLORS.ember : COLORS.gold, 'right');

		const b = this.restartBox;
		c.fillStyle = 'rgba(12,26,51,.8)';
		rrect(c, b.x, b.y, b.w, b.h, 16);
		c.fill();
		label(c, 'Restart', W / 2, b.y + b.h / 2, 15, COLORS.ice, 'center', null);
		c.restore();
	}
}
