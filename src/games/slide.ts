import { COLORS, drawTexts, ell, label, rand, rrect, updateTexts, type FloatText } from './draw';
import { drawLofiArt } from './lofi-art';
import { drawSuiCoin } from './sui-coin';
import { H, W, type Game, type GameHost, type GameState } from './types';

type Dir = 'up' | 'down' | 'left' | 'right';
type Cell = 'ice' | 'rock' | 'exit';

/**
 * Slippery Slope: Lofi slides until something stops him. Collect every coin, then slide into the cave.
 * The cave is shut (solid, like a rock) until the last coin is picked up.
 * No clock: each puzzle adds moves to a shared budget, and the run ends when the budget runs out.
 */
interface Puzzle {
	grid: Cell[][];
	sx: number;
	sy: number;
	/** cell keys (y * GC + x) of the coins */
	coins: number[];
	par: number;
}

interface Pt {
	px: number;
	py: number;
}

const GC = 7;
const GR = 9;
const CELL = 44;
const GX = (W - GC * CELL) / 2;
const GY = 104;
// board frame bounds, used for the cached board image
const BX = GX - 8;
const BY = GY - 8;
const BW = GC * CELL + 16;
const BH = GR * CELL + 16;
const DIRS: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/**
 * Points: solving a puzzle, matching par, and each coin, all times the puzzle's multiplier,
 * plus a bonus for a streak of par solves in a row. Badge tiers are 100 / 250 / 500.
 */
const SOLVE_PTS = 3;
const PAR_PTS = 2;
const COIN_PTS = 1;
/** x1 for puzzles 1 to 10, x2 for 11 to 20, and so on up to x4. Keep in step with shared/games.ts. */
export const pointsMult = (level: number) => Math.min(4, 1 + Math.floor(level / 10));
/** Extra points for the nth par solve in a row: none for the first, then 1, 2, ... up to 5. */
export const streakBonus = (streak: number) => Math.min(5, Math.max(0, streak - 1));
/** A hint shows the next best slide and costs this many moves. */
const HINT_COST = 2;
/** How far the layout is lifted so the score, board and buttons sit centred on screen. */
const LIFT = 25;
/** Undo takes back the last slide for this many moves (the slide itself stays spent). */
const UNDO_COST = 1;

/** Board colours change every 10 puzzles: tile A, tile B, frame, background top, background bottom. */
const THEMES = [
	['#cde6f8', '#d8ecfb', '#7fb3e0', '#0f2547', '#1d3f70'], // glacier
	['#dcd6f5', '#e6e1fa', '#9a8fd6', '#1e1a47', '#3a3170'], // twilight
	['#cdeee6', '#daf5ee', '#6fc2ad', '#0f3a3a', '#1d5a55'], // aurora
	['#f6dccd', '#fae6da', '#e0a07f', '#3a1f2a', '#6a3a40'], // sunset
	['#d4dbe6', '#e0e6ef', '#8a9ab3', '#10141f', '#283246'], // midnight
];

/**
 * Moves a puzzle adds to the budget on top of its par. Generous early, then none, then one short,
 * so the moves banked early drain away and even a perfect run ends eventually.
 */
export const spareMoves = (level: number) => (level < 3 ? 3 : level < 8 ? 2 : level < 12 ? 1 : level < 20 ? 0 : -1);
const coinCount = (level: number) => (level < 2 ? 1 : level < 6 ? 2 : 3);

/**
 * One slide. Coins are collected as Lofi passes over them. The cave stops him only once it is open
 * (all coins collected, possibly earlier in this same slide); while shut it blocks like a rock.
 */
export function slide(p: Puzzle, x: number, y: number, mask: number, dx: number, dy: number) {
	const full = (1 << p.coins.length) - 1;
	const path: [number, number][] = [];
	for (;;) {
		const nx = x + dx;
		const ny = y + dy;
		if (nx < 0 || ny < 0 || nx >= GC || ny >= GR) break;
		const cell = p.grid[ny][nx];
		if (cell === 'rock' || (cell === 'exit' && mask !== full)) break;
		x = nx;
		y = ny;
		path.push([x, y]);
		const ci = p.coins.indexOf(y * GC + x);
		if (ci >= 0) mask |= 1 << ci;
		if (cell === 'exit') break;
	}
	return { x, y, mask, path, won: p.grid[y][x] === 'exit' };
}

/** Fewest slides to collect every coin and reach the cave, or -1 if it cannot be done. */
export function solvePuzzle(p: Puzzle) {
	const key = (x: number, y: number, m: number) => (m * GR + y) * GC + x;
	const seen = new Set([key(p.sx, p.sy, 0)]);
	let frontier: [number, number, number][] = [[p.sx, p.sy, 0]];
	for (let d = 1; frontier.length && d <= 30; d++) {
		const next: [number, number, number][] = [];
		for (const [x, y, m] of frontier) {
			for (const [dx, dy] of Object.values(DIRS)) {
				const r = slide(p, x, y, m, dx, dy);
				if (!r.path.length) continue;
				if (r.won) return d;
				const k = key(r.x, r.y, r.mask);
				if (seen.has(k)) continue;
				seen.add(k);
				next.push([r.x, r.y, r.mask]);
			}
		}
		frontier = next;
	}
	return -1;
}

/** The first slide of a shortest finish from this spot, and how many slides that finish takes. */
export function bestMove(p: Puzzle, x: number, y: number, mask: number): { dir: Dir; left: number } | null {
	const key = (x: number, y: number, m: number) => (m * GR + y) * GC + x;
	const seen = new Set([key(x, y, mask)]);
	let frontier: [number, number, number, Dir | null][] = [[x, y, mask, null]];
	for (let d = 1; frontier.length && d <= 30; d++) {
		const next: [number, number, number, Dir | null][] = [];
		for (const [fx, fy, m, first] of frontier) {
			for (const [dir, [dx, dy]] of Object.entries(DIRS) as [Dir, [number, number]][]) {
				const r = slide(p, fx, fy, m, dx, dy);
				if (!r.path.length) continue;
				if (r.won) return { dir: first ?? dir, left: d };
				const k = key(r.x, r.y, r.mask);
				if (seen.has(k)) continue;
				seen.add(k);
				next.push([r.x, r.y, r.mask, first ?? dir]);
			}
		}
		frontier = next;
	}
	return null;
}

/** A random puzzle that is solvable with every coin collected. Higher levels need more moves. */
export function makePuzzle(level: number): Puzzle {
	const want = Math.min(9, 3 + Math.floor(level / 2));
	const nCoins = coinCount(level);
	let fallback: Puzzle | null = null;
	for (let tries = 0; tries < 600; tries++) {
		const grid: Cell[][] = Array.from({ length: GR }, () => Array<Cell>(GC).fill('ice'));
		const density = 0.17 + Math.min(0.06, level * 0.006);
		for (let y = 0; y < GR; y++) for (let x = 0; x < GC; x++) if (Math.random() < density) grid[y][x] = 'rock';
		grid[Math.floor(rand(0, 3))][Math.floor(rand(0, GC))] = 'exit';
		const sx = Math.floor(rand(0, GC));
		const sy = GR - 1 - Math.floor(rand(0, 2));
		if (grid[sy][sx] !== 'ice') continue;
		const coins: number[] = [];
		for (let i = 0; i < 40 && coins.length < nCoins; i++) {
			const x = Math.floor(rand(0, GC));
			const y = Math.floor(rand(0, GR));
			const k = y * GC + x;
			if (grid[y][x] === 'ice' && !(x === sx && y === sy) && !coins.includes(k)) coins.push(k);
		}
		if (coins.length < nCoins) continue;
		const cand = { grid, sx, sy, coins, par: 0 };
		const par = solvePuzzle(cand);
		if (par < 0) continue;
		cand.par = par;
		if (par >= want && par <= want + 2) return cand;
		if (par >= 2 && (!fallback || Math.abs(par - want) < Math.abs(fallback.par - want))) fallback = cand;
	}
	if (fallback) return fallback;
	// always solvable last resort: an open board, one coin on the way up to the cave
	const grid: Cell[][] = Array.from({ length: GR }, () => Array<Cell>(GC).fill('ice'));
	grid[0][3] = 'exit';
	return { grid, sx: 3, sy: GR - 1, coins: [4 * GC + 3], par: 1 };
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
	private coinsGot = 0;
	private level = 0;
	/** moves left in the shared budget */
	private budget = 0;
	private texts: FloatText[] = [];
	private p!: Puzzle;
	private x = 0;
	private y = 0;
	private mask = 0;
	/** moves spent on this puzzle, restarts included (par is judged on these) */
	private moves = 0;
	private trail: { from: Pt; to: Pt }[] = [];
	private anim: { from: Pt; to: Pt; u: number; dur: number; path: [number, number][]; dir: Dir; mask: number; won: boolean } | null = null;
	private winT = 0;
	private endT = 0;
	private down: { x: number; y: number } | null = null;
	private restartBox = { x: GX, y: GY + GR * CELL + 20, w: 96, h: 32 };
	private undoBox = { x: GX + 106, y: GY + GR * CELL + 20, w: 96, h: 32 };
	private hintBox = { x: GX + 212, y: GY + GR * CELL + 20, w: 96, h: 32 };
	/** where Lofi was before each slide on this attempt, for Undo */
	private history: { x: number; y: number; mask: number }[] = [];
	/** par solves in a row */
	private streak = 0;
	/** direction the last hint pointed, shown until the next slide */
	private hint: Dir | null = null;
	/** fewest slides left to finish this puzzle from where Lofi stands */
	private need = 0;
	/** true while the budget is close to what this puzzle still needs; flashT pulses the counter */
	private low = false;
	private flashT = 0;
	private board: HTMLCanvasElement | null = null;
	private boardP: Puzzle | null = null;
	private boardTheme = -1;
	private boardScale = 0;

	constructor(private host: GameHost) {
		this.reset();
	}

	resize(w: number, h: number) {
		this.vw = w;
		this.vh = h;
	}

	/**
	 * The board is laid out in a W by H frame, centred in the window. Its content runs from the score
	 * at the top to the buttons, which hang below the frame, so it is lifted to sit in the true middle.
	 */
	private offset() {
		return { ox: (this.vw - W) / 2, oy: (this.vh - H) / 2 - LIFT };
	}

	reset() {
		this.t = 0;
		this.score = 0;
		this.solved = 0;
		this.parHits = 0;
		this.coinsGot = 0;
		this.level = 0;
		this.texts = [];
		this.down = null;
		this.endT = 0;
		this.budget = 0;
		this.streak = 0;
		this.low = false;
		this.flashT = 0;
		this.next();
	}

	start() {
		// from the menu, play the puzzle the menu was already showing instead of rolling a new one
		const fresh = this.state === 'idle' && this.level === 0 && this.solved === 0 && this.moves === 0;
		if (fresh) {
			this.place();
			this.texts = [];
		} else this.reset();
		this.state = 'play';
	}

	/** Load the next puzzle and add its moves to the budget. */
	private next() {
		this.p = makePuzzle(this.level);
		this.budget += this.p.par + spareMoves(this.level);
		this.moves = 0;
		this.place();
	}

	/** Put Lofi back on the start square with no coins. Moves already spent stay spent. */
	private place() {
		this.x = this.p.sx;
		this.y = this.p.sy;
		this.mask = 0;
		this.trail = [];
		this.anim = null;
		this.winT = 0;
		this.hint = null;
		this.history = [];
		this.checkLow();
	}

	private get canUndo() {
		return this.state === 'play' && !this.anim && !this.winT && this.history.length > 0 && this.budget > UNDO_COST;
	}

	/** Take back the last slide: Lofi goes back and any coins it picked up return. Costs UNDO_COST moves. */
	private undo() {
		if (!this.canUndo) {
			this.host.sfx.land();
			return;
		}
		const h = this.history.pop()!;
		this.x = h.x;
		this.y = h.y;
		this.mask = h.mask;
		this.trail.pop();
		this.budget -= UNDO_COST;
		this.moves += UNDO_COST;
		this.hint = null;
		const c = cellXY(this.x, this.y);
		this.text(`-${UNDO_COST} move`, c.px, c.py - 30, COLORS.ice, 14);
		this.host.sfx.click();
		this.checkLow();
	}

	/** Work out how many slides this puzzle still needs, and warn once when the budget gets close to it. */
	private checkLow() {
		this.need = bestMove(this.p, this.x, this.y, this.mask)?.left ?? 0;
		const low = this.budget <= Math.max(3, this.need + 1);
		if (low && !this.low && this.state === 'play') {
			this.flashT = 1.2;
			this.host.sfx.warn();
		}
		this.low = low;
	}

	private restart() {
		const atStart = this.mask === 0 && this.x === this.p.sx && this.y === this.p.sy;
		if (this.state !== 'play' || this.winT || this.anim || atStart) return;
		this.place();
		this.host.sfx.click();
	}

	/** A hint is offered only while there is a way out and enough moves to pay for it and still finish. */
	private get canHint() {
		return this.state === 'play' && !this.anim && !this.winT && !this.hint && this.need > 0 && this.budget - HINT_COST >= this.need;
	}

	/**
	 * Show the next best slide for HINT_COST moves. It charges nothing when Lofi has slid somewhere with
	 * no way out, or when paying would leave too few moves to finish.
	 */
	private useHint() {
		if (this.state !== 'play' || this.anim || this.winT || this.hint) return;
		const b = bestMove(this.p, this.x, this.y, this.mask);
		if (!b || this.budget - HINT_COST < b.left) {
			this.host.sfx.land();
			return;
		}
		this.budget -= HINT_COST;
		this.hint = b.dir;
		const c = cellXY(this.x, this.y);
		this.text(`-${HINT_COST} moves`, c.px, c.py - 30, COLORS.ice, 14);
		this.host.sfx.click();
		this.checkLow();
	}

	private text(txt: string, x: number, y: number, col: string, size = 18, life = 1) {
		this.texts.push({ txt, x, y, col, size, life });
	}

	private move(dir: Dir) {
		if (this.state !== 'play' || this.anim || this.winT || this.budget <= 0) return;
		const [dx, dy] = DIRS[dir];
		const r = slide(this.p, this.x, this.y, this.mask, dx, dy);
		if (!r.path.length) {
			this.host.sfx.land();
			return;
		}
		this.history.push({ x: this.x, y: this.y, mask: this.mask });
		this.moves++;
		this.budget--;
		this.hint = null;
		const from = cellXY(this.x, this.y);
		const to = cellXY(r.x, r.y);
		this.anim = { from, to, u: 0, dur: Math.max(0.08, r.path.length * 0.07), path: r.path, dir, mask: r.mask, won: r.won };
		this.trail.push({ from, to });
		this.x = r.x;
		this.y = r.y;
		this.host.sfx.whoosh();
	}

	private get full() {
		return (1 << this.p.coins.length) - 1;
	}

	update(dt: number) {
		if (this.state !== 'play' && this.state !== 'ending') return;
		this.t += dt;
		this.texts = updateTexts(this.texts, dt);
		if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);
		if (this.state === 'ending') {
			this.endT -= dt;
			if (this.endT <= 0) this.finish();
			return;
		}
		if (this.anim) {
			const a = this.anim;
			a.u = Math.min(1, a.u + dt / a.dur);
			const cx = a.from.px + (a.to.px - a.from.px) * a.u;
			const cy = a.from.py + (a.to.py - a.from.py) * a.u;
			// pick coins up as Lofi actually passes them, so the sound matches the picture
			this.p.coins.forEach((k, i) => {
				if (this.mask & (1 << i) || !(a.mask & (1 << i))) return;
				const c = cellXY(k % GC, Math.floor(k / GC));
				if (Math.hypot(c.px - cx, c.py - cy) < 22 || a.u >= 1) {
					this.mask |= 1 << i;
					this.host.sfx.flake();
					if (this.mask === this.full) this.caveOpenText();
				}
			});
			if (a.u >= 1) {
				this.anim = null;
				if (a.won) this.win();
				else {
					this.host.sfx.land();
					if (this.budget <= 0) this.outOfMoves();
					else this.checkLow();
				}
			}
		}
		if (this.winT > 0) {
			this.winT -= dt;
			if (this.winT <= 0) {
				this.winT = 0;
				this.level++;
				this.next();
			}
		}
	}

	/** "Cave open!" goes just under the cave, kept inside the board, so it never meets the win popup above it. */
	private caveOpenText() {
		for (let y = 0; y < GR; y++)
			for (let x = 0; x < GC; x++)
				if (this.p.grid[y][x] === 'exit') {
					const c = cellXY(x, y);
					this.text('Cave open!', Math.min(Math.max(c.px, GX + 52), GX + GC * CELL - 52), c.py + 40, COLORS.gold, 16);
				}
	}

	private win() {
		this.solved++;
		const nCoins = this.p.coins.length;
		this.coinsGot += nCoins;
		const mult = pointsMult(this.level);
		let pts = (SOLVE_PTS + nCoins * COIN_PTS) * mult;
		const c = cellXY(this.x, this.y);
		if (this.moves <= this.p.par) {
			this.streak++;
			pts += PAR_PTS * mult + streakBonus(this.streak);
			this.parHits++;
			this.text(`Par! +${pts}`, c.px, c.py - 30, COLORS.gold, 20);
			if (this.streak >= 2) this.text(`${this.streak} in a row`, c.px, c.py - 8, COLORS.snow, 13);
			this.host.sfx.perfect(Math.min(5, 2 + this.streak));
		} else {
			this.streak = 0;
			this.text(`+${pts}`, c.px, c.py - 30, COLORS.snow, 20);
			this.host.sfx.perfect(0);
		}
		this.score += pts;
		this.winT = 0.7;
	}

	private outOfMoves() {
		this.state = 'ending';
		this.endT = 1.1;
		const c = cellXY(this.x, this.y);
		this.text('Out of moves', c.px, c.py - 30, COLORS.ember, 18);
		this.host.sfx.splash();
	}

	private finish() {
		this.state = 'over';
		this.host.onOver({
			game: this.id,
			score: this.score,
			durationMs: Math.round(this.t * 1000),
			headline: 'Out of moves',
			stats: [
				{ label: 'Puzzles', value: String(this.solved) },
				{ label: 'At par', value: String(this.parHits) },
				{ label: 'Sui coins', value: String(this.coinsGot) },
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
		const inside = (r: { x: number; y: number; w: number; h: number }) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
		if (inside(b)) {
			this.restart();
			return;
		}
		if (inside(this.hintBox)) {
			this.useHint();
			return;
		}
		if (inside(this.undoBox)) {
			this.undo();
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
		if (key === 'h' || key === 'H') {
			this.useHint();
			return true;
		}
		if (key === 'u' || key === 'U' || key === 'z' || key === 'Z' || key === 'Backspace') {
			this.undo();
			return true;
		}
		return false;
	}
	keyUp() {}
	releaseInput() {
		this.down = null;
	}

	// ---------- drawing ----------
	private drawCave(c: CanvasRenderingContext2D, cx: number, cy: number, open: boolean, t: number, left: number) {
		if (open) {
			c.fillStyle = `rgba(255,207,92,${0.3 + 0.15 * Math.sin(t * 4)})`;
			ell(c, cx, cy - 2, 23, 23);
		}
		c.fillStyle = '#eef7ff';
		c.beginPath();
		c.arc(cx, cy, 19, Math.PI, 0);
		c.lineTo(cx + 19, cy + 14);
		c.lineTo(cx - 19, cy + 14);
		c.closePath();
		c.fill();
		// shut: the mouth is packed with snow; open: dark entrance
		c.fillStyle = open ? COLORS.night : '#b9d3ec';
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
		if (!open) label(c, String(left), cx, cy + 6, 13, COLORS.night2, 'center', null);
	}

	/** A chevron pointing dir, centred on (cx, cy). */
	private renderBoard(scale: number, tileA: string, tileB: string, frame: string) {
		const cv = document.createElement('canvas');
		cv.width = Math.ceil(BW * scale);
		cv.height = Math.ceil(BH * scale);
		const c = cv.getContext('2d')!;
		c.scale(scale, scale);
		c.translate(-BX, -BY);
		c.fillStyle = frame;
		rrect(c, BX, BY, BW, BH, 14);
		c.fill();
		for (let y = 0; y < GR; y++) {
			for (let x = 0; x < GC; x++) {
				const px = GX + x * CELL;
				const py = GY + y * CELL;
				c.fillStyle = (x + y) % 2 ? tileB : tileA;
				c.fillRect(px, py, CELL, CELL);
				c.strokeStyle = 'rgba(255,255,255,.7)';
				c.lineWidth = 1.5;
				c.beginPath();
				c.moveTo(px + 8, py + 12);
				c.lineTo(px + 18, py + 8);
				c.stroke();
				if (this.p.grid[y][x] === 'rock') {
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
				}
			}
		}
		return cv;
	}

	private chevron(c: CanvasRenderingContext2D, cx: number, cy: number, dir: Dir, size: number) {
		const a = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir];
		c.save();
		c.translate(cx, cy);
		c.rotate(a);
		c.beginPath();
		c.moveTo(-size * 0.5, -size * 0.7);
		c.lineTo(size * 0.5, 0);
		c.lineTo(-size * 0.5, size * 0.7);
		c.stroke();
		c.restore();
	}

	draw(c: CanvasRenderingContext2D, t: number) {
		const [tileA, tileB, frame, bgTop, bgBottom] = THEMES[Math.floor(this.level / 10) % THEMES.length];
		const g = c.createLinearGradient(0, 0, 0, this.vh);
		g.addColorStop(0, bgTop);
		g.addColorStop(1, bgBottom);
		c.fillStyle = g;
		c.fillRect(0, 0, this.vw, this.vh);
		const { ox, oy } = this.offset();
		c.save();
		c.translate(ox, oy);

		const coinsLeft = this.p.coins.length - [...this.p.coins.keys()].filter((i) => this.mask & (1 << i)).length;
		// the frame, tiles and rocks only change per puzzle, so they are drawn once into a cached canvas
		const scale = Math.abs(c.getTransform().a) || 1;
		const theme = Math.floor(this.level / 10) % THEMES.length;
		if (!this.board || this.boardP !== this.p || this.boardTheme !== theme || this.boardScale !== scale) {
			this.board = this.renderBoard(scale, tileA, tileB, frame);
			this.boardP = this.p;
			this.boardTheme = theme;
			this.boardScale = scale;
		}
		c.drawImage(this.board, BX, BY, BW, BH);
		for (let y = 0; y < GR; y++) {
			for (let x = 0; x < GC; x++) {
				if (this.p.grid[y][x] === 'exit') {
					this.drawCave(c, GX + x * CELL + CELL / 2, GY + y * CELL + CELL / 2 + 4, coinsLeft === 0, t, coinsLeft);
				}
			}
		}
		this.p.coins.forEach((k, i) => {
			if (this.mask & (1 << i)) return;
			const p = cellXY(k % GC, Math.floor(k / GC));
			drawSuiCoin(c, p.px, p.py, 11, t, i);
		});

		c.strokeStyle = 'rgba(98,140,200,.5)';
		c.lineWidth = 2;
		for (const s of this.trail) {
			const horizontal = s.from.py === s.to.py;
			for (const k of [-1, 1]) {
				const ox2 = horizontal ? 0 : 5 * k;
				const oy2 = horizontal ? 5 * k : 0;
				c.beginPath();
				c.moveTo(s.from.px + ox2, s.from.py + 14 + oy2);
				c.lineTo(s.to.px + ox2, s.to.py + 14 + oy2);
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
		// small enough that on the top row his head stays inside the board's frame
		drawLofiArt(c, lx, ly + 20 - hopUp, 0.34, {
			t,
			lean: dir === 'left' ? -0.25 : dir === 'right' ? 0.25 : 0,
			arms: this.winT > 0 ? 1 : this.anim ? 0.5 : 0,
			flip: dir === 'left',
		});
		// hint: a pulsing gold arrow beside Lofi pointing the way to slide
		if (this.hint && !this.anim) {
			const [dx, dy] = DIRS[this.hint];
			const p = cellXY(this.x, this.y);
			const bob = 4 * Math.sin(t * 8);
			c.strokeStyle = COLORS.gold;
			c.lineWidth = 5;
			c.lineCap = 'round';
			c.lineJoin = 'round';
			this.chevron(c, p.px + dx * (30 + bob), p.py + dy * (30 + bob), this.hint, 12);
			c.lineCap = 'butt';
			c.lineJoin = 'miter';
		}
		drawTexts(c, this.texts);

		// HUD: score left, moves left in the middle, puzzle and par right
		const low = this.low && this.state === 'play';
		const pulse = this.flashT > 0 ? 1 + 0.25 * Math.abs(Math.sin(this.flashT * 10)) : 1;
		const mult = pointsMult(this.level);
		label(c, String(this.score), 26, 56, 38, COLORS.snow, 'left');
		if (this.streak >= 2) label(c, `${this.streak} in a row`, 26, 88, 12, COLORS.gold, 'left');
		label(c, String(this.budget), W / 2, 56, Math.round(30 * pulse), low ? COLORS.ember : COLORS.snow);
		label(c, this.budget === 1 ? 'move left' : 'moves left', W / 2, 80, 12, low ? COLORS.ember : COLORS.ice);
		label(c, `Puzzle ${this.level + 1}${mult > 1 ? `  x${mult}` : ''}`, W - 20, 52, 13, COLORS.ice, 'right');
		label(c, `Par ${this.p.par}`, W - 20, 72, 13, this.moves > this.p.par ? COLORS.ember : COLORS.gold, 'right');

		const button = (b: { x: number; y: number; w: number; h: number }, text: string, on: boolean) => {
			c.fillStyle = 'rgba(12,26,51,.8)';
			rrect(c, b.x, b.y, b.w, b.h, 16);
			c.fill();
			label(c, text, b.x + b.w / 2, b.y + b.h / 2, 15, on ? COLORS.ice : 'rgba(170,200,230,.4)', 'center', null);
		};
		button(this.restartBox, 'Restart', true);
		button(this.undoBox, `Undo  -${UNDO_COST}`, this.canUndo);
		button(this.hintBox, `Hint  -${HINT_COST}`, this.canHint);
		c.restore();
	}
}
