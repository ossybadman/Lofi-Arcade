import { points } from '../lib/best';
import { clamp, COLORS, drawTexts, ell, label, rand, reduceMotion, updateTexts, type FloatText } from './draw';
import { drawFlag } from './flag';
import { drawCoin, drawDoor } from './slide-blocks';
import { BX, BY, CELL, GC, GR, GX, GY, type Cell } from './slide-grid';
import { FOOT, paintBoard, paintButton, sceneAt, type Scene } from './slide-scenes';
import { CHEER } from './lofi';
import { Slide, Slider } from './slider';
import { H, W, type Game, type GameHost, type GameState } from './types';

type Dir = 'up' | 'down' | 'left' | 'right';

/**
 * Slippery Slope: Lofi slides until something stops him. Collect every coin, then slide to the door.
 * The door is shut (solid, like a rock) until the last coin is picked up.
 * No clock: each puzzle adds moves to a shared budget. Three hearts each buy a Restart with the
 * puzzle's moves back, and running out of moves spends one by itself; with none left the run ends.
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
/** How far the layout is lifted so the score, board and buttons sit centered on screen. */
const LIFT = 25;
/** Undo takes back the last slide for this many moves (the slide itself stays spent). */
const UNDO_COST = 1;
/** Hearts a run starts with. Each Restart spends one and gives the puzzle's moves back. */
const HEARTS = 3;
/** How long the door takes to swing open or shut, in seconds. */
const SWING = 0.28;
/** His feet are this far under the middle of his tile. */
const FEET = 20;
/** How long one scene, and one board, takes to turn into the next. */
const DAY_TURNS = 1.1;
const BOARD_TURNS = 0.2;
/** In the last few puzzles before the next scene, one part of it is made ready whenever he has stood still this long. */
const [AHEAD, THINKS] = [3, 0.4];

/**
 * Moves a puzzle adds to the budget on top of its par. Generous early, then none, but never short,
 * so a run only runs out of moves through extra slides, undos and hints, never from the puzzles alone.
 */
export const spareMoves = (level: number) => (level < 3 ? 3 : level < 8 ? 2 : level < 12 ? 1 : 0);
const coinCount = (level: number) => (level < 2 ? 1 : level < 6 ? 2 : 3);

/**
 * One slide. Coins are collected as Lofi passes over them. The door lets him in only once it is open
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

/** Fewest slides to collect every coin and reach the door, or -1 if it cannot be done. */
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

/** A random puzzle that is solvable with every coin collected. Higher levels need a few more moves. */
export function makePuzzle(level: number): Puzzle {
	const want = Math.min(7, 3 + Math.floor(level / 3));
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
		if (par >= want && par <= want + 1) return cand;
		if (par >= 2 && (!fallback || Math.abs(par - want) < Math.abs(fallback.par - want))) fallback = cand;
	}
	if (fallback) return fallback;
	// always solvable last resort: an open board, one coin on the way up to the door
	const grid: Cell[][] = Array.from({ length: GR }, () => Array<Cell>(GC).fill('ice'));
	grid[0][3] = 'exit';
	return { grid, sx: 3, sy: GR - 1, coins: [4 * GC + 3], par: 1 };
}

const cellXY = (x: number, y: number): Pt => ({ px: GX + x * CELL + CELL / 2, py: GY + y * CELL + CELL / 2 });

export class SlipperySlope implements Game {
	readonly id = 'slide' as const;
	state: GameState = 'idle';
	best = 0;

	private vw = W;
	private vh = H;
	private foot = 0;

	private t = 0;
	private score = 0;
	private solved = 0;
	/** puzzles solved in the fewest moves there are */
	private perfects = 0;
	private coinsGot = 0;
	private level = 0;
	/** moves left in the shared budget */
	private budget = 0;
	/** the budget when this puzzle began, which a Restart gives back */
	private startBudget = 0;
	/** restarts left; out of moves with none left ends the run */
	private hearts = HEARTS;
	/** counts down after running out of moves with a heart left, then a heart is spent to restart */
	private refillT = 0;
	private texts: FloatText[] = [];
	private p!: Puzzle;
	private x = 0;
	private y = 0;
	private mask = 0;
	/** moves spent on this puzzle since it began or started over (par is judged on these) */
	private moves = 0;
	private trail: { from: Pt; to: Pt }[] = [];
	/** his slide right now: from where to where, how he goes, how long he has, and how much of the way is behind him */
	private anim: { from: Pt; to: Pt; way: Slide; t: number; u: number; dir: Dir; mask: number; won: boolean } | null = null;
	/** where the player sent him while he was still sliding: he goes there as soon as he stands */
	private then: Dir | null = null;
	/** Goes from 1 to 0 after a win, while he holds a Sui coin over his head. The next puzzle is already there. */
	private cheer = 0;
	/** How far the door is open, 0 to 1. */
	private door = 0;
	/** Counts down after a coin, while the number on the door is big. */
	private pulse = 0;
	private him = new Slider();
	/** Which way he looks: 1 is right, -1 is left. */
	private side = 1;
	/** This puzzle can beat the best, so its door has the flag. */
	private marked = false;
	private endT = 0;
	private down: { x: number; y: number } | null = null;
	/** the key of the last slide */
	private slid = '';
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
	/** the frame, tiles and rocks only change per puzzle, so they are drawn once */
	private board: HTMLCanvasElement | null = null;
	private boardOf: [Puzzle, Scene, scale: number] | null = null;
	/** the board before this one, which fades out over it */
	private last: { board: HTMLCanvasElement; since: number } | null = null;
	/** the scene's background, drawn once per scene and view size since it is costly */
	private bg: HTMLCanvasElement | null = null;
	private bgOf: { scene: Scene; key: string } | null = null;
	/** the next scene: its land, painted ahead, and how many of its parts are ready */
	private ahead: { bg: HTMLCanvasElement; scene: Scene; key: string; ready: number } | null = null;
	/** how long he has been standing, with nothing over his head and no finger on the screen */
	private still = 0;
	/** the scene before this one, which fades out over it */
	private past: { bg: HTMLCanvasElement; since: number } | null = null;

	constructor(private host: GameHost) {
		this.reset();
	}

	resize(w: number, h: number, foot = 0) {
		this.vw = w;
		this.vh = h;
		this.foot = foot;
	}

	private get scene() {
		return sceneAt(this.level);
	}

	get snowy() {
		return this.scene.snowy;
	}

	/**
	 * The board is laid out in a W by H frame, centered in the window. Its content runs from the score
	 * at the top to the buttons, which hang below the frame, so it is lifted to sit in the true middle.
	 */
	private offset() {
		return { ox: (this.vw - W) / 2, oy: (this.vh - H) / 2 - LIFT };
	}

	reset() {
		this.t = 0;
		this.score = 0;
		this.solved = 0;
		this.perfects = 0;
		this.coinsGot = 0;
		this.level = 0;
		this.texts = [];
		this.endT = 0;
		this.budget = 0;
		this.hearts = HEARTS;
		this.refillT = 0;
		this.streak = 0;
		this.low = false;
		this.flashT = 0;
		this.side = 1;
		this.past = null;
		this.last = null;
		this.next();
	}

	start() {
		// from the menu, play the puzzle the menu was already showing instead of rolling a new one
		const fresh = this.state === 'idle' && this.level === 0 && this.solved === 0 && this.moves === 0;
		if (fresh) {
			this.place();
			this.texts = [];
		} else this.reset();
		this.markBest();
		this.state = 'play';
	}

	/** Load the next puzzle and add its moves to the budget. */
	private next() {
		this.p = makePuzzle(this.level);
		this.budget += this.p.par + spareMoves(this.level);
		this.startBudget = this.budget;
		this.moves = 0;
		this.door = 0;
		// a swipe that began on the last puzzle is not for this one
		this.down = null;
		this.markBest();
		this.place();
	}

	/** The flag stands at the door of the first puzzle that is worth enough to beat the best. */
	private markBest() {
		const most = (SOLVE_PTS + PAR_PTS + this.p.coins.length * COIN_PTS) * pointsMult(this.level) + streakBonus(this.streak + 1);
		this.marked = this.best > 0 && this.score <= this.best && this.score + most > this.best;
	}

	/** Put Lofi back on the start square with no coins. Moves already spent stay spent. */
	private place() {
		this.x = this.p.sx;
		this.y = this.p.sy;
		this.mask = 0;
		this.trail = [];
		this.anim = null;
		this.then = null;
		this.cheer = 0;
		this.hint = null;
		this.history = [];
		this.checkLow();
	}

	private get canUndo() {
		return this.state === 'play' && !this.anim && this.history.length > 0 && this.budget > UNDO_COST;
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
		this.say(`-${UNDO_COST} move`, COLORS.ice, 14);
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

	/** Restart is offered while a heart is left and the puzzle is not already fresh. */
	private get canRestart() {
		const fresh = this.mask === 0 && this.x === this.p.sx && this.y === this.p.sy && this.budget === this.startBudget;
		return this.state === 'play' && !this.anim && !fresh && this.hearts > 0;
	}

	/** Spend a heart: Lofi goes back to the start with the moves the puzzle began with. */
	private restart() {
		if (!this.canRestart) {
			if (this.state === 'play' && !this.anim) this.host.sfx.land();
			return;
		}
		this.hearts--;
		this.refillT = 0;
		this.budget = this.startBudget;
		this.moves = 0;
		this.place();
		this.say('-1 heart', COLORS.ember, 14);
		this.host.sfx.click();
	}

	/** A hint is offered only while there is a way out and enough moves to pay for it and still finish. */
	private get canHint() {
		return this.state === 'play' && !this.anim && !this.hint && this.need > 0 && this.budget - HINT_COST >= this.need;
	}

	/**
	 * Show the next best slide for HINT_COST moves. It charges nothing when Lofi has slid somewhere with
	 * no way out, or when paying would leave too few moves to finish.
	 */
	private useHint() {
		if (this.state !== 'play' || this.anim || this.hint) return;
		const b = bestMove(this.p, this.x, this.y, this.mask);
		if (!b || this.budget - HINT_COST < b.left) {
			this.host.sfx.land();
			return;
		}
		this.budget -= HINT_COST;
		this.hint = b.dir;
		// its arrow is where his coin would be
		this.cheer = 0;
		this.say(`-${HINT_COST} moves`, COLORS.ice, 14);
		this.host.sfx.click();
		this.checkLow();
	}

	/**
	 * Words where Lofi is, one thing at a time, kept inside the board. They rise from `over` him. In the first two rows that
	 * would be into the score, so there they rise from under him and are gone before they reach his feet.
	 */
	private say(txt: string, col: string, size: number, over = 47) {
		const { px, py } = cellXY(this.x, this.y);
		const x = clamp(px, GX + 56, GX + GC * CELL - 56);
		this.texts = [{ txt, x, y: py + (this.y < 2 ? 82 : -over), col, size, life: 1 }];
	}

	/** Send him off. While he still slides it is kept until he stands. True when the player's press was used. */
	private move(dir: Dir): boolean {
		if (this.state !== 'play') return false;
		if (this.anim) {
			this.then = dir;
			return true;
		}
		if (this.budget <= 0) return false;
		const [dx, dy] = DIRS[dir];
		const r = slide(this.p, this.x, this.y, this.mask, dx, dy);
		if (!r.path.length) {
			this.host.sfx.land();
			return false;
		}
		this.history.push({ x: this.x, y: this.y, mask: this.mask });
		this.moves++;
		this.budget--;
		this.hint = null;
		this.cheer = 0;
		// he never slides through his own words
		if (dy) this.texts = [];
		const from = cellXY(this.x, this.y);
		const to = cellXY(r.x, r.y);
		if (dir === 'left' || dir === 'right') this.side = dir === 'left' ? -1 : 1;
		this.anim = { from, to, way: new Slide(r.path.length * CELL), t: 0, u: 0, dir, mask: r.mask, won: r.won };
		this.trail.push({ from, to });
		this.x = r.x;
		this.y = r.y;
		this.host.sfx.whoosh();
		return true;
	}

	/** The middle of him right now. */
	private get here(): Pt {
		if (!this.anim) return cellXY(this.x, this.y);
		const { from, to, u } = this.anim;
		return { px: from.px + (to.px - from.px) * u, py: from.py + (to.py - from.py) * u };
	}

	private get full() {
		return (1 << this.p.coins.length) - 1;
	}

	update(dt: number) {
		if (this.state !== 'play' && this.state !== 'ending') return;
		this.t += dt;
		this.texts = updateTexts(this.texts, dt);
		this.him.step(dt, this.anim ? DIRS[this.anim.dir] : [0, 0], this.anim ? this.anim.way.pace(this.anim.t) : 0);
		if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);
		if (this.cheer > 0) this.cheer = Math.max(0, this.cheer - dt * CHEER);
		this.still = this.anim || this.cheer > 0 || this.down ? 0 : this.still + dt;
		if (this.state === 'ending') {
			this.endT -= dt;
			if (this.endT <= 0) this.finish();
			return;
		}
		this.door = clamp(this.door + (this.mask === this.full ? dt : -dt) / SWING, 0, 1);
		this.pulse = Math.max(0, this.pulse - dt / 0.3);
		if (this.anim) {
			const a = this.anim;
			a.t += dt;
			a.u = a.t >= a.way.time ? 1 : a.way.at(a.t) / a.way.at(a.way.time);
			const { px, py } = this.here;
			// pick coins up as Lofi actually passes them, so the sound matches the picture
			this.p.coins.forEach((k, i) => {
				if (this.mask & (1 << i) || !(a.mask & (1 << i))) return;
				const c = cellXY(k % GC, Math.floor(k / GC));
				if (Math.hypot(c.px - px, c.py - py) < 22 || a.u >= 1) {
					this.mask |= 1 << i;
					this.pulse = 1;
					this.host.sfx.flake();
				}
			});
			if (a.u >= 1) {
				const { then } = this;
				this.anim = this.then = null;
				if (a.won) this.win();
				else {
					this.host.sfx.land();
					if (this.budget > 0) this.checkLow();
					else if (this.hearts > 0) this.outOfMovesWithHeart();
					else this.outOfMoves();
					if (then) this.move(then);
				}
			}
		}
		if (this.refillT > 0) {
			this.refillT -= dt;
			if (this.refillT <= 0) this.restart();
		}
	}

	/** He is through the door: the next puzzle is there at once, and he starts it with a Sui coin over his head. */
	private win() {
		this.solved++;
		const nCoins = this.p.coins.length;
		this.coinsGot += nCoins;
		const mult = pointsMult(this.level);
		let pts = (SOLVE_PTS + nCoins * COIN_PTS) * mult;
		const par = this.moves <= this.p.par;
		this.streak = par ? this.streak + 1 : 0;
		if (par) {
			pts += PAR_PTS * mult + streakBonus(this.streak);
			this.perfects++;
		}
		this.score += pts;
		this.level++;
		this.next();
		this.cheer = 1;
		// over his coin
		if (par) this.say(`Perfect! +${pts}`, COLORS.gold, 20, 60);
		else this.say(`+${pts}`, COLORS.snow, 20, 60);
		this.host.sfx.perfect(par ? Math.min(5, 2 + this.streak) : 0);
	}

	/** Out of moves with a heart left: say so, then a heart is spent and the puzzle starts over by itself. */
	private outOfMovesWithHeart() {
		this.say('Out of moves', COLORS.ember, 18);
		this.host.sfx.warn();
		this.refillT = 0.9;
	}

	/** A small heart centered at (x, y) in the scene's style, filled while it is still there. */
	private heart(c: CanvasRenderingContext2D, st: Scene['heart'], x: number, y: number, s: number, full: boolean) {
		c.beginPath();
		c.moveTo(x, y + s * 0.9);
		c.bezierCurveTo(x - s * 1.4, y, x - s * 0.9, y - s * 1.1, x, y - s * 0.4);
		c.bezierCurveTo(x + s * 0.9, y - s * 1.1, x + s * 1.4, y, x, y + s * 0.9);
		c.closePath();
		c.save();
		if (full && st.glow) {
			c.shadowColor = st.glow;
			c.shadowBlur = 10;
		}
		c.fillStyle = full ? st.full : st.empty;
		c.fill();
		c.restore();
		c.lineWidth = 2;
		c.strokeStyle = full ? st.line : st.emptyLine;
		c.stroke();
		// a small shine on a full heart
		if (full) {
			c.fillStyle = 'rgba(255,255,255,.55)';
			ell(c, x - s * 0.42, y - s * 0.32, s * 0.22, s * 0.16, -0.6);
		}
	}

	private outOfMoves() {
		this.state = 'ending';
		this.endT = 1.1;
		this.say('Out of moves', COLORS.ember, 18);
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
				{ label: 'Perfects', value: String(this.perfects) },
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
	keyDown(key: string, again = false) {
		const map: Record<string, Dir> = {
			ArrowUp: 'up', w: 'up', W: 'up',
			ArrowDown: 'down', s: 'down', S: 'down',
			ArrowLeft: 'left', a: 'left', A: 'left',
			ArrowRight: 'right', d: 'right', D: 'right',
		};
		if (map[key]) {
			// held down, a key slides him only once: the next puzzle is there at once, and its first slide is a new press
			if (!(again && key === this.slid) && this.move(map[key])) this.slid = key;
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
		this.then = null;
	}

	// ---------- drawing ----------
	/** Paint what was there before over what is there now, less and less of it. False once it is gone. */
	private fades(c: CanvasRenderingContext2D, what: HTMLCanvasElement, since: number, takes: number, t: number, x: number, y: number, w: number, h: number) {
		const left = 1 - (t - since) / takes;
		if (left <= 0 || left > 1) return false;
		c.globalAlpha = left;
		c.drawImage(what, x, y, w, h);
		c.globalAlpha = 1;
		return true;
	}

	/** The land behind the board. When the scene changes, the one before fades out over it. */
	private drawLand(c: CanvasRenderingContext2D, scale: number, t: number) {
		const { scene, foot } = this;
		// The picture is a whole number of screen points wide and high, and the window often is not. So it is painted to its
		// own edge and shown at its own size: squeezed to fit, it leaves a dark line at the right and bottom of the window.
		const wide = Math.ceil(this.vw * scale);
		const high = Math.ceil(this.vh * scale);
		const vw = wide / scale;
		const vh = high / scale;
		const key = `${vw} ${vh} ${foot} ${scale}`;
		const picture = (paint: (land: CanvasRenderingContext2D) => void) => {
			const cv = document.createElement('canvas');
			cv.width = wide;
			cv.height = high;
			const land = cv.getContext('2d')!;
			land.scale(scale, scale);
			paint(land);
			return cv;
		};
		const landOf = (of: Scene) => picture((land) => of.bg(land, vw, vh, foot));
		if (!this.bg || this.bgOf?.scene !== scene || this.bgOf.key !== key) {
			const before = this.bgOf?.key === key && this.level > 0 && !reduceMotion ? this.bg : null;
			if (before) {
				// with its clouds or stars where they are right now
				const last = before.getContext('2d');
				if (last) this.bgOf!.scene.live?.(last, vw, vh, t);
				this.past = { bg: before, since: t };
			}
			this.bg = this.ahead?.scene === scene && this.ahead.key === key ? this.ahead.bg : landOf(scene);
			this.bgOf = { scene, key };
			this.ahead = null;
		}
		// A new scene takes a moment, and in some browsers each thing that is new in it a tenth of a second the first time. So the
		// next one is made ready while he stands and the player thinks: each part is drawn once, under the land that is there now.
		const next = sceneAt(this.level + AHEAD);
		if (next !== scene && this.still > THINKS) {
			if (this.ahead?.scene !== next) this.ahead = { bg: landOf(next), scene: next, key, ready: 0 };
			const { bg } = this.ahead;
			const parts = [
				() => c.drawImage(bg, 0, 0, vw, vh),
				() => next.live?.(c, vw, vh, t),
				() => {
					const board = paintBoard(next, scale, this.p.grid);
					c.drawImage(board, 0, 0, board.width / scale, board.height / scale);
				},
				() => {
					drawDoor(c, W / 2, H / 2, { open: 0.5, left: 1, t, look: next.door });
					this.drawHud(c, next);
				},
			];
			parts[this.ahead.ready++]?.();
			this.still = 0;
		}
		c.drawImage(this.bg, 0, 0, vw, vh);
		scene.live?.(c, vw, vh, t);
		if (this.past && !this.fades(c, this.past.bg, this.past.since, DAY_TURNS, t, 0, 0, vw, vh)) this.past = null;
	}

	/** Lofi, seen from the middle of his tile. */
	private drawHim(c: CanvasRenderingContext2D, x: number, y: number, t: number) {
		this.him.draw(c, x, y + FEET, { side: this.side, cheer: this.cheer, t });
	}

	/** A chevron pointing dir, centered on (cx, cy). */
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
		const { scene } = this;
		const scale = Math.abs(c.getTransform().a) || 1;
		this.drawLand(c, scale, t);
		const { ox, oy } = this.offset();
		// the board's picture goes on whole points of the screen, or its grain would be blurred
		const whole = (at: number, from: number) => Math.round((at + from) * scale) / scale - from;
		c.save();
		c.translate(whole(ox, BX), whole(oy, BY));

		if (!this.board || !this.boardOf || this.boardOf[0] !== this.p || this.boardOf[1] !== scene || this.boardOf[2] !== scale) {
			this.last = this.board && this.boardOf?.[2] === scale && this.level > 0 && !reduceMotion ? { board: this.board, since: t } : null;
			this.board = paintBoard(scene, scale, this.p.grid);
			this.boardOf = [this.p, scene, scale];
		}
		// some scenes make the picture a little larger than the board, for its shadow
		c.drawImage(this.board, BX, BY, this.board.width / scale, this.board.height / scale);
		if (this.last && !this.fades(c, this.last.board, this.last.since, BOARD_TURNS, t, BX, BY, this.last.board.width / scale, this.last.board.height / scale)) this.last = null;

		const left = this.p.coins.filter((_, i) => !(this.mask & (1 << i))).length;
		for (let y = 0; y < GR; y++)
			for (let x = 0; x < GC; x++) {
				if (this.p.grid[y][x] !== 'exit') continue;
				const { px, py } = cellXY(x, y);
				drawDoor(c, px, py + FOOT, { open: this.door, left, pulse: this.pulse, t: reduceMotion ? 0 : t, look: scene.door });
				if (this.marked && this.state !== 'idle') drawFlag(c, px + 17, py + FOOT + 3, 0.3, t);
			}
		this.p.coins.forEach((k, i) => {
			if (this.mask & (1 << i)) return;
			const p = cellXY(k % GC, Math.floor(k / GC));
			drawCoin(c, p.px, p.py);
		});

		c.strokeStyle = scene.trail;
		c.lineWidth = 2;
		const here = this.here;
		for (const s of this.trail) {
			const horizontal = s.from.py === s.to.py;
			// the last one grows with him
			const to = this.anim && s === this.trail.at(-1) ? here : s.to;
			for (const k of [-1, 1]) {
				const ox2 = horizontal ? 0 : 5 * k;
				const oy2 = horizontal ? 5 * k : 0;
				c.beginPath();
				c.moveTo(s.from.px + ox2, s.from.py + 14 + oy2);
				c.lineTo(to.px + ox2, to.py + 14 + oy2);
				c.stroke();
			}
		}

		this.drawHim(c, here.px, here.py, t);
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

		this.drawHud(c, scene);
		c.restore();
	}

	/** Score left, moves left in the middle, puzzle and hearts right, and the three buttons under the board. */
	private drawHud(c: CanvasRenderingContext2D, scene: Scene) {
		const low = this.low && this.state === 'play';
		const pulse = this.flashT > 0 ? 1 + 0.25 * Math.abs(Math.sin(this.flashT * 10)) : 1;
		const mult = pointsMult(this.level);
		label(c, points(this.score), 26, 56, 38, COLORS.score, 'left');
		if (this.streak >= 2) label(c, `streak ×${this.streak}`, 26, 88, 12, COLORS.gold, 'left');
		label(c, String(this.budget), W / 2, 56, Math.round(30 * pulse), low ? COLORS.ember : COLORS.snow);
		label(c, this.budget === 1 ? 'move left' : 'moves left', W / 2, 80, 12, low ? COLORS.ember : COLORS.ice);
		label(c, `Puzzle ${this.level + 1}${mult > 1 ? `  ×${mult}` : ''}`, W - 20, 52, 13, COLORS.ice, 'right');
		for (let i = 0; i < HEARTS; i++) this.heart(c, scene.heart, W - 30 - (HEARTS - 1 - i) * 24, 76, 9, i < this.hearts);
		// outside a run the footer is on show; in a short window it lies over the buttons, so they stay out of it
		if (this.state !== 'play' && this.state !== 'ending' && this.offset().oy + this.restartBox.y + this.restartBox.h > this.vh - this.foot) return;
		paintButton(c, scene, this.restartBox, 'Restart', this.canRestart);
		paintButton(c, scene, this.undoBox, `Undo  -${UNDO_COST}`, this.canUndo);
		paintButton(c, scene, this.hintBox, `Hint  -${HINT_COST}`, this.canHint);
	}
}
