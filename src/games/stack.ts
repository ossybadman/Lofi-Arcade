import { COLORS, clamp, drawTexts, ell, label, mod, rand, updateTexts, type FloatText } from './draw';
import { FUJI_HEIGHT, Fuji } from './fuji';
import { drawLofiArt } from './lofi-art';
import { H, W, type Game, type GameHost, type GameState } from './types';

interface Ball {
	x: number;
	y: number;
	r: number;
	a: number;
	golden: boolean;
	/** Landing squash, 1 on impact easing to 0. */
	sq?: number;
	/** Perfect glow, 1 on impact fading to 0. */
	glow?: number;
}

/** A soft puff of powder where a ball lands. */
interface Puff {
	x: number;
	y: number;
	vx: number;
	life: number;
}

interface Loose extends Ball {
	vx: number;
	vy: number;
	/** How far the ball has burst into a heap of snow on the ground, 0 to 1; undefined while airborne. */
	splat?: number;
	/** Set once it has touched the tower, so the soft touch plays only on first contact. */
	touched?: boolean;
}

interface Drop extends Ball {
	vx: number;
	vy: number;
}

/** Ground line in world space. Camera moves up as the tower grows. */
const G = 470;
const GRAVITY = 1500;
const GOLDEN_EVERY = 7;
const GOLDEN_BONUS = 3;
/** Balls it takes for the tower to draw level with Mount Fuji's summit. */
const SUMMIT_BALLS = 100;
const LARGEST = 42;
const SMALLEST = 28;
/** How far up the climb n balls is, 0 to 1. Balls shrink and swing faster evenly all the way to the summit. */
const climbed = (n: number) => Math.min(1, n / SUMMIT_BALLS);
/** The size of the next ball, after n have landed. */
const ballRadius = (n: number) => LARGEST - (LARGEST - SMALLEST) * climbed(n);
/** How fast the next ball swings, after n have landed. */
const swingSpeed = (n: number) => 1.5 + 1.5 * climbed(n);

/** How far off centre a ball can land and still count as Perfect. */
const PERFECT = 7;

/** Stars as fractions of the view, so they fill any window size. */
const stars = Array.from({ length: 320 }, () => ({ x: Math.random(), y: Math.random(), r: rand(0.5, 1.6), tw: rand(0, 6) }));
/** Soft snow patches on the ground, like the Iceberg Hop ridge: position across a 360 wide tile, depth below the surface, and size. */
const GROUND_PATCHES = Array.from({ length: 6 }, () => ({ x: rand(0, W), y: rand(18, 220), size: rand(16, 28) }));

/**
 * Gameplay runs in a fixed 360 wide world (the swing width never changes, so scores stay fair
 * on every screen). Only the scenery around it stretches to fill the window.
 */

export class SnowballStack implements Game {
	readonly id = 'stack' as const;
	state: GameState = 'idle';

	private balls: Ball[] = [];
	private swingR = 42;
	private phase = -Math.PI / 2;
	private swingSpeed = 1.6;
	private drop: Drop | null = null;
	private cam = 0;
	private camV = 0;
	/** Where the highest falling ball sat on screen when the fall began; the camera holds it there. */
	private camLock: number | null = null;
	private score = 0;
	private streak = 0;
	private bestStreak = 0;
	private perfects = 0;
	private loose: Loose[] = [];
	private puffs: Puff[] = [];
	private texts: FloatText[] = [];
	private endT = 0;
	private reason = '';
	private cheer = 0;
	private t = 0;
	private vw = W;
	private vh = H;
	private fuji = new Fuji();
	/** Where the top of the tower will be once it is level with Fuji's summit. */
	private summitY = 0;
	/** The ground's grain texture, and the canvas it was made for. */
	private auroraRay: HTMLCanvasElement | null = null;
	private grain: CanvasPattern | null = null;
	private grainFor: CanvasRenderingContext2D | null = null;

	constructor(private host: GameHost) {
		this.reset();
	}

	resize(w: number, h: number) {
		this.vw = w;
		this.vh = h;
	}

	/** Shift from world space to screen space: centre the tower and keep the ground near the bottom. */
	private offset() {
		return { ox: this.vw / 2 - W / 2, oy: this.vh - H };
	}

	reset() {
		this.balls = [{ x: W / 2, y: G - 46, r: 46, a: 0, golden: false }];
		this.swingR = 42;
		this.phase = -Math.PI / 2;
		this.swingSpeed = 1.6;
		this.drop = null;
		this.cam = 0;
		this.camV = 0;
		this.camLock = null;
		this.score = 0;
		this.streak = 0;
		this.bestStreak = 0;
		this.perfects = 0;
		this.loose = [];
		this.puffs = [];
		this.texts = [];
		this.endT = 0;
		this.reason = '';
		this.cheer = 0;
		this.t = 0;
		this.aimSummit();
	}

	/** Work out the tower's height at the summit ball: what stands now, plus the balls still to come. */
	private aimSummit() {
		const top = this.top();
		const landed = this.balls.length - 1;
		if (landed > SUMMIT_BALLS) return;
		this.summitY = top.y - top.r;
		for (let n = landed; n < SUMMIT_BALLS; n++) this.summitY -= 2 * ballRadius(n);
	}

	/** How far Fuji has sunk: its summit draws level with the top of the tower on the summit ball. */
	private fujiSink() {
		const { oy } = this.offset();
		// the camera keeps the swinging ball, its rope and the score above the tower, as in update()
		const above = 2 * SMALLEST + 120 + 130;
		const camThen = Math.min(-1, this.summitY - above + oy);
		return ((FUJI_HEIGHT + above - G - oy) * this.cam) / camThen;
	}

	start() {
		// the menu shows a freshly built world that never updates while idle: play that one instead of rolling a new one
		if (this.state !== 'idle') this.reset();
		this.state = 'play';
	}

	private top() {
		return this.balls[this.balls.length - 1];
	}

	private nextGolden() {
		return this.balls.length % GOLDEN_EVERY === 0;
	}

	private swingPos() {
		const top = this.top();
		const r = this.swingR;
		const amp = W / 2 - r - 12;
		return { x: W / 2 + amp * Math.sin(this.phase), y: top.y - top.r - r - 120, r };
	}

	private text(txt: string, x: number, y: number, col: string, size = 18) {
		this.texts.push({ txt, x, y, col, life: 1, size });
	}

	private tap() {
		if (this.state !== 'play' || this.drop) return;
		const p = this.swingPos();
		this.drop = { x: p.x, y: p.y, r: p.r, a: 0, vx: 0, vy: 0, golden: this.nextGolden() };
		this.host.sfx.drop();
	}

	private fail(reason: string) {
		this.state = 'ending';
		this.endT = 1.4;
		this.reason = reason;
		this.host.sfx.topple();
	}

	update(dt: number) {
		if (this.state !== 'play' && this.state !== 'ending') return;
		this.t += dt;
		if (this.state === 'play') {
			this.phase += this.swingSpeed * dt;
			const d = this.drop;
			if (d) {
				d.vy += GRAVITY * dt;
				d.y += d.vy * dt;
				d.x += d.vx * dt;
				const top = this.top();
				const dx = d.x - top.x;
				const sum = d.r + top.r;
				if (Math.abs(dx) < sum) {
					const restY = top.y - Math.sqrt(sum * sum - dx * dx);
					if (d.y >= restY) this.land(d, top, dx, sum, restY);
				} else if (d.y > G - d.r) {
					this.drop = null;
					const miss: Loose = { ...d, vx: 0, vy: 0 };
					this.loose.push(miss);
					this.splat(miss);
					this.fail('Missed the tower');
				}
			}
		} else this.endT -= dt;
		for (const b of this.loose) {
			if (b.splat !== undefined) {
				b.splat = Math.min(1, b.splat + dt * 5);
				continue;
			}
			if (b.sq) b.sq = Math.max(0, b.sq - dt * 5);
			b.vy += GRAVITY * dt;
			b.x += b.vx * dt;
			b.y += b.vy * dt;
			b.a += (b.vx * dt) / b.r;
			// the first time a falling ball touches the tower it gets the same soft squash and puff as a landing
			const hit = this.slideOver(b, b.r);
			if (hit && !b.touched) {
				b.touched = true;
				b.sq = 1;
				this.puffs.push({ x: hit.x, y: hit.y, vx: -40, life: 1 }, { x: hit.x, y: hit.y, vx: 40, life: 1 });
			}
			if (b.y > G - b.r) this.splat(b);
		}
		// falling balls push each other apart instead of passing through one another
		const air = this.loose.filter((b) => b.splat === undefined);
		for (let i = 0; i < air.length; i++) {
			for (let j = i + 1; j < air.length; j++) {
				const p = air[i];
				const q = air[j];
				const nx = q.x - p.x;
				const ny = q.y - p.y;
				const dist = Math.hypot(nx, ny);
				const sum = p.r + q.r;
				if (dist <= 0 || dist >= sum) continue;
				const ux = nx / dist;
				const uy = ny / dist;
				const push = (sum - dist) / 2;
				p.x -= ux * push;
				p.y -= uy * push;
				q.x += ux * push;
				q.y += uy * push;
				// share the closing speed so they nudge rather than bounce
				const vn = (q.vx - p.vx) * ux + (q.vy - p.vy) * uy;
				if (vn < 0) {
					p.vx += (vn / 2) * ux;
					p.vy += (vn / 2) * uy;
					q.vx -= (vn / 2) * ux;
					q.vy -= (vn / 2) * uy;
				}
			}
		}
		// follow the tower so the swinging ball, its hook and most of its rope stay inside the window:
		// the top of the swinging ball sits at least 130px below the top edge, clear of the score
		const top = this.top();
		const swingTop = top.y - top.r - 2 * this.swingR - 120;
		let camTarget = Math.min(0, swingTop + this.offset().oy - 130);
		let falling = 0;
		if (this.state === 'ending') {
			// after a fall the camera rides down with the highest falling ball: it falls smoothly and is the
			// last to land, so the camera never jumps as the others reach the ground
			// lock onto the highest falling ball where it is on screen the moment the fall starts, then move
			// with it: the balls all drop together, so the whole fall keeps its place on screen
			let hi: Loose | null = null;
			for (const b of this.loose) {
				if (b.splat === undefined) {
					if (!hi || b.y < hi.y) hi = b;
					falling++;
				}
			}
			if (hi && this.camLock === null) this.camLock = hi.y - this.cam;
			const follow = hi && this.camLock !== null ? hi.y - this.camLock : 0;
			// only ever pan down towards the ground; if it is all on screen already, stay put
			camTarget = Math.max(this.cam, Math.min(0, follow));
			// a critically damped spring that also matches the ball's own speed, so the camera keeps pace with
			// the fall, then eases to a stop on the ground
			const targetV = hi && follow < 0 ? Math.max(0, hi.vy) : 0;
			const k = 60;
			this.camV += ((camTarget - this.cam) * k + (targetV - this.camV) * 2 * Math.sqrt(k)) * dt;
			// brake in time to glide to a stop on the ground rather than hitting it
			this.camV = clamp(this.camV, 0, Math.sqrt(2 * 5000 * Math.max(0, -this.cam)));
			this.cam = Math.min(0, this.cam + this.camV * dt);
			if (this.cam === 0) this.camV = 0;
		} else this.cam += (camTarget - this.cam) * Math.min(1, dt * 4);
		// the run ends once everything has landed and the camera has reached the ground
		if (this.state === 'ending' && this.endT <= 0 && ((!falling && Math.abs(this.cam - camTarget) < 2 && this.camV < 20) || this.endT < -4)) {
			this.finish();
			return;
		}
		if (this.cheer > 0) this.cheer = Math.max(0, this.cheer - dt * 1.2);
		for (const b of this.balls) {
			if (b.sq) b.sq = Math.max(0, b.sq - dt * 5);
			if (b.glow) b.glow = Math.max(0, b.glow - dt * 1.5);
		}
		for (const p of this.puffs) {
			p.x += p.vx * dt;
			p.vx *= 1 - dt * 4;
			p.life -= dt * 2;
		}
		this.puffs = this.puffs.filter((p) => p.life > 0);
		this.texts = updateTexts(this.texts, dt);
	}

	private land(d: Drop, top: Ball, dx: number, sum: number, restY: number) {
		const sfx = this.host.sfx;
		this.drop = null;
		if (Math.abs(dx) > sum * 0.62) {
			// it squashes against the ball below, puffs, and slides off the side instead of bouncing
			const dir = Math.sign(dx);
			this.loose.push({ ...d, y: restY, vx: dir * 110, vy: 0, sq: 1, touched: true });
			const ang = Math.atan2(restY - top.y, dx);
			const cx = top.x + Math.cos(ang) * top.r;
			const cy = top.y + Math.sin(ang) * top.r;
			this.puffs.push({ x: cx, y: cy, vx: dir * 40, life: 1 }, { x: cx, y: cy, vx: -dir * 30, life: 1 });
			this.fail('It rolled right off');
			return;
		}
		let x = d.x;
		let y = restY;
		let points = 1;
		const perfect = Math.abs(dx) < PERFECT;
		if (perfect) {
			x = top.x;
			y = top.y - sum;
			this.streak++;
			this.perfects++;
			this.bestStreak = Math.max(this.bestStreak, this.streak);
			points += Math.min(this.streak, 3);
			this.cheer = 1;
			this.text(this.streak > 1 ? `Perfect ×${this.streak}` : 'Perfect!', x, y - d.r - 18, COLORS.gold);
			sfx.perfect(this.streak);
		} else {
			this.streak = 0;
			sfx.thud();
		}
		if (d.golden) {
			points += GOLDEN_BONUS;
			this.text(`Golden +${GOLDEN_BONUS}`, x, y - d.r - 40, COLORS.gold, 16);
		}
		this.score += points;
		this.balls.push({ x, y, r: d.r, a: rand(0, 6), golden: d.golden, sq: 1, glow: perfect ? 1 : 0 });
		// one small puff of powder on each side, where the two balls meet
		const cy = y + d.r * 0.9;
		this.puffs.push({ x: x - d.r * 0.45, y: cy, vx: -40, life: 1 }, { x: x + d.r * 0.45, y: cy, vx: 40, life: 1 });

		const n = this.balls.length - 1;
		this.aimSummit();
		this.swingR = ballRadius(n);
		if (perfect && this.streak % 3 === 0) {
			this.swingR = Math.min(42, this.swingR + 4);
			this.text('Bigger ball!', W / 2, y - 80, COLORS.lofi, 15);
		}
		this.swingSpeed = swingSpeed(n);
		this.checkBalance();
	}

	/** Slide over the tower instead of passing through it: push out and drop the inward speed. */
	private slideOver(o: { x: number; y: number; vx: number; vy: number }, r: number) {
		let hit: { x: number; y: number } | null = null;
		for (const t of this.balls) {
			const nx = o.x - t.x;
			const ny = o.y - t.y;
			const dist = Math.hypot(nx, ny);
			const sum = r + t.r;
			if (dist > 0 && dist < sum) {
				const ux = nx / dist;
				const uy = ny / dist;
				o.x = t.x + ux * sum;
				o.y = t.y + uy * sum;
				const vn = o.vx * ux + o.vy * uy;
				if (vn < 0) {
					o.vx -= vn * ux;
					o.vy -= vn * uy;
				}
				hit = { x: t.x + ux * t.r, y: t.y + uy * t.r };
			}
		}
		return hit;
	}

	/** A falling ball hits the ground and bursts into a soft heap of snow instead of bouncing. */
	private splat(b: Loose) {
		b.y = G - b.r;
		b.vx = 0;
		b.vy = 0;
		b.splat = 0;
		for (const side of [-1, 1]) {
			this.puffs.push(
				{ x: b.x + side * b.r * 0.6, y: G - 6, vx: side * 70, life: 1 },
				{ x: b.x + side * b.r * 0.2, y: G - b.r * 0.5, vx: side * 30, life: 1 },
			);
		}
	}

	/** Traces one heap of snow where a ball burst: a low lumpy mound plus a few clumps knocked loose. */
	private heapPath(c: CanvasRenderingContext2D, b: Loose) {
		const k = b.splat ?? 0;
		const e = 1 - (1 - k) * (1 - k);
		const w = b.r * (1 + 0.45 * e);
		const h = b.r * (2 - 1.45 * e);
		const x = b.x;
		c.moveTo(x - w, G);
		c.bezierCurveTo(x - w, G - h * 0.55, x - w * 0.6, G - h * 0.95, x - w * 0.25, G - h * 0.9);
		c.bezierCurveTo(x - w * 0.1, G - h * 1.05, x + w * 0.2, G - h * 1.02, x + w * 0.35, G - h * 0.85);
		c.bezierCurveTo(x + w * 0.7, G - h * 0.9, x + w, G - h * 0.5, x + w, G);
		c.closePath();
		const clumps: [number, number][] = [[-1.25, 0.16], [-1.05, 0.1], [1.15, 0.14], [1.38, 0.09]];
		for (const [dx, cr] of clumps) {
			const cx = x + dx * w * (0.8 + 0.2 * e);
			const rr = b.r * cr;
			c.moveTo(cx + rr, G - rr * 0.8);
			c.arc(cx, G - rr * 0.8, rr, 0, Math.PI * 2);
		}
		return { x, w, h };
	}

	/**
	 * All heaps drawn as one pile: every outline goes down first at double width, then every fill on top,
	 * so where heaps overlap only the outer edge of the pile keeps its line.
	 */
	private drawHeaps(c: CanvasRenderingContext2D, heaps: Loose[]) {
		if (!heaps.length) return;
		c.strokeStyle = COLORS.outline;
		c.lineWidth = 4;
		c.lineJoin = 'round';
		for (const b of heaps) {
			c.beginPath();
			this.heapPath(c, b);
			c.stroke();
		}
		for (const b of heaps) {
			c.beginPath();
			const { x, w, h } = this.heapPath(c, b);
			const g = c.createRadialGradient(x - w * 0.3, G - h * 0.8, w * 0.1, x, G - h * 0.3, w * 1.3);
			if (b.golden) {
				g.addColorStop(0, '#fff6d8');
				g.addColorStop(0.6, '#ffe08a');
				g.addColorStop(1, '#d9a43a');
			} else {
				g.addColorStop(0, '#ffffff');
				g.addColorStop(0.6, '#e6effb');
				g.addColorStop(1, '#b6c9e3');
			}
			c.fillStyle = g;
			c.fill();
		}
	}

	private checkBalance() {
		const b = this.balls;
		for (let k = 1; k < b.length; k++) {
			let m = 0;
			let mx = 0;
			for (let j = k; j < b.length; j++) {
				const w = b[j].r * b[j].r;
				m += w;
				mx += w * b[j].x;
			}
			const com = mx / m;
			const sup = b[k - 1];
			const off = com - sup.x;
			if (Math.abs(off) > sup.r * 0.72) {
				const dir = Math.sign(off);
				const falling = b.splice(k);
				// the broken part tips over: higher balls swing out faster, nothing is thrown upward
				falling.forEach((f, i) => this.loose.push({ ...f, vx: dir * (40 + i * 30), vy: 0 }));
				// a soft puff where the tower snapped
				const f0 = falling[0];
				const d = Math.hypot(f0.x - sup.x, f0.y - sup.y) || 1;
				const bx = sup.x + ((f0.x - sup.x) / d) * sup.r;
				const by = sup.y + ((f0.y - sup.y) / d) * sup.r;
				this.puffs.push({ x: bx, y: by, vx: dir * 45, life: 1 }, { x: bx, y: by, vx: -dir * 35, life: 1 });
				this.text('Timber!', sup.x, sup.y - sup.r - 30, COLORS.ember, 22);
				this.fail('The tower toppled');
				return;
			}
		}
	}

	private height() {
		const top = this.top();
		return (G - (top.y - top.r)) / 100;
	}

	private finish() {
		this.state = 'over';
		this.host.onOver({
			game: this.id,
			score: this.score,
			durationMs: Math.round(this.t * 1000),
			headline: this.reason,
			stats: [
				{ label: 'Snowballs', value: String(this.balls.length - 1) },
				{ label: 'Height', value: `${this.height().toFixed(1)} m` },
				{ label: 'Perfects', value: String(this.perfects) },
				{ label: 'Best streak', value: String(this.bestStreak) },
			],
		});
	}

	// ---------- input ----------
	pointerDown() {
		this.tap();
	}
	pointerMove() {}
	pointerUp() {}
	keyDown(key: string) {
		if (key === ' ' || key === 'Enter' || key === 'ArrowDown' || key === 'ArrowUp') {
			this.tap();
			return true;
		}
		return false;
	}
	keyUp() {}
	releaseInput() {}

	// ---------- drawing ----------
	private snowball(c: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, golden: boolean, sq = 0, glow = 0) {
		if (glow > 0) {
			const halo = c.createRadialGradient(x, y, r * 0.9, x, y, r * 1.45);
			halo.addColorStop(0, `rgba(255,226,140,${(0.4 * glow).toFixed(3)})`);
			halo.addColorStop(1, 'rgba(255,226,140,0)');
			c.fillStyle = halo;
			c.beginPath();
			c.arc(x, y, r * 1.45, 0, Math.PI * 2);
			c.fill();
		}
		if (sq <= 0) return this.snowballBody(c, x, y, r, a, golden);
		// a slight squash about the bottom of the ball that springs back
		const k = sq * 0.08;
		c.save();
		c.translate(x, y + r);
		c.scale(1 + k, 1 - k);
		c.translate(-x, -(y + r));
		this.snowballBody(c, x, y, r, a, golden);
		c.restore();
	}

	private snowballBody(c: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, golden: boolean) {
		const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
		if (golden) {
			g.addColorStop(0, '#fff6d8');
			g.addColorStop(0.6, '#ffe08a');
			g.addColorStop(1, '#d9a43a');
		} else {
			g.addColorStop(0, '#ffffff');
			g.addColorStop(0.6, '#e6effb');
			g.addColorStop(1, '#b6c9e3');
		}
		c.fillStyle = g;
		c.beginPath();
		c.arc(x, y, r, 0, Math.PI * 2);
		c.fill();
		c.strokeStyle = COLORS.outline;
		c.lineWidth = 2;
		c.stroke();
		c.fillStyle = golden ? 'rgba(190,130,30,.35)' : 'rgba(140,170,210,.35)';
		for (let i = 0; i < 4; i++) {
			const ang = a + i * 1.7;
			ell(c, x + Math.cos(ang) * r * 0.55, y + Math.sin(ang) * r * 0.5, r * 0.12, r * 0.08, ang);
		}
	}

	/** A rope coming down from above, fading in at the top, ending in a small metal hook at the top of the ball. */
	private drawHanger(c: CanvasRenderingContext2D, x: number, y: number) {
		const top = y - 110;
		const g = c.createLinearGradient(0, top, 0, y - 8);
		g.addColorStop(0, 'rgba(214,190,150,0)');
		g.addColorStop(0.35, 'rgba(214,190,150,.9)');
		g.addColorStop(1, 'rgba(214,190,150,1)');
		c.strokeStyle = g;
		c.lineWidth = 3;
		c.lineCap = 'round';
		c.beginPath();
		c.moveTo(x, top);
		c.lineTo(x, y - 12);
		c.stroke();
		// twists along the rope
		c.strokeStyle = 'rgba(150,115,75,.55)';
		c.lineWidth = 1;
		c.beginPath();
		for (let k = y - 20; k > top + 30; k -= 7) {
			c.moveTo(x - 1.5, k);
			c.lineTo(x + 1.5, k - 3);
		}
		c.stroke();
		// the hook
		c.strokeStyle = COLORS.outline;
		c.lineWidth = 4.5;
		c.beginPath();
		c.moveTo(x, y - 13);
		c.lineTo(x, y - 4);
		c.arc(x + 4, y - 4, 4, Math.PI, Math.PI * 0.15, true);
		c.stroke();
		c.strokeStyle = '#b8c6d8';
		c.lineWidth = 2.2;
		c.stroke();
		// the knot where rope meets hook
		c.fillStyle = '#d6bf96';
		c.strokeStyle = COLORS.outline;
		c.lineWidth = 1.5;
		c.beginPath();
		c.arc(x, y - 14, 3, 0, Math.PI * 2);
		c.fill();
		c.stroke();
	}

	draw(c: CanvasRenderingContext2D, t: number, dt: number) {
		const cam = this.cam;
		const vw = this.vw;
		const vh = this.vh;
		const { ox, oy } = this.offset();
		const sky = c.createLinearGradient(0, 0, 0, vh);
		sky.addColorStop(0, '#081329');
		sky.addColorStop(1, '#25467a');
		c.fillStyle = sky;
		c.fillRect(0, 0, vw, vh);
		const span = vh * 1.6;
		const nStars = Math.min(stars.length, Math.round((70 * vw * vh) / (W * H)));
		for (let i = 0; i < nStars; i++) {
			const s = stars[i];
			const y = mod(s.y * span - cam * 0.25, span) - vh * 0.3;
			c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + s.tw);
			c.fillStyle = '#ffffff';
			ell(c, s.x * vw, y, s.r, s.r);
		}
		c.globalAlpha = 1;

		// the moon and the aurora stay up in the sky for the whole climb
		this.drawMoon(c, vw);
		this.drawAurora(c, vw, t);

		// Mount Fuji sinks slower than the stack, so the climb shows more and more of it up to the summit
		const fujiTop = G + oy + this.fujiSink() - FUJI_HEIGHT;
		const cloudBase = FUJI_HEIGHT - G - oy;
		this.fuji.draw(c, vw, vh, fujiTop, t);

		c.save();
		c.translate(ox, oy - cam);
		c.fillStyle = '#e8f1fc';
		c.fillRect(-ox - 10, G, vw + 20, vh + 400);
		// fine snow grain and soft patches, the same texture as the Iceberg Hop ridge
		const grain = this.groundGrain(c);
		if (grain) {
			c.fillStyle = grain;
			c.fillRect(-ox - 10, G, vw + 20, vh + 400);
		}
		c.fillStyle = 'rgba(140,160,195,.16)';
		for (let tx = Math.floor((-ox - 40) / W) * W; tx < vw - ox + 40; tx += W) {
			for (const p of GROUND_PATCHES) {
				const x = tx + p.x;
				const y = G + p.y;
				c.beginPath();
				c.ellipse(x, y, p.size * 1.4, p.size * 0.45, 0, 0, Math.PI * 2);
				c.ellipse(x + p.size * 0.7, y - p.size * 0.15, p.size * 0.8, p.size * 0.35, 0, 0, Math.PI * 2);
				c.fill();
			}
		}
		c.fillStyle = '#c9dbf0';
		c.fillRect(-ox - 10, G, vw + 20, 4);

		const ending = this.state === 'ending' || this.state === 'over';
		drawLofiArt(c, W / 2 - 112, G + 2, 0.85, {
			t,
			arms: ending ? 0.15 : this.cheer > 0 ? 0.6 + 0.4 * Math.sin(t * 16) : 0.05,
			bob: this.state === 'play',
			flip: true,
		});

		for (const b of this.balls) this.snowball(c, b.x, b.y, b.r, b.a, b.golden, b.sq, b.glow);
		this.drawHeaps(c, this.loose.filter((b) => b.splat !== undefined));
		for (const b of this.loose) if (b.splat === undefined) this.snowball(c, b.x, b.y, b.r, b.a, b.golden, b.sq);
		// powder puffs: soft white wisps with no outline
		for (const p of this.puffs) {
			c.save();
			c.globalAlpha = p.life * 0.8;
			c.translate(p.x, p.y);
			const s = 6 + (1 - p.life) * 6;
			c.scale(s * 1.5, s);
			const mist = c.createRadialGradient(0, 0, 0, 0, 0, 1);
			mist.addColorStop(0, 'rgba(255,255,255,.95)');
			mist.addColorStop(1, 'rgba(255,255,255,0)');
			c.fillStyle = mist;
			c.beginPath();
			c.arc(0, 0, 1, 0, Math.PI * 2);
			c.fill();
			c.restore();
		}

		if (this.state === 'play') {
			if (this.drop) this.snowball(c, this.drop.x, this.drop.y, this.drop.r, 0, this.drop.golden);
			else {
				const p = this.swingPos();
				const top = this.top();
				c.setLineDash([3, 6]);
				c.strokeStyle = 'rgba(255,207,92,.55)';
				c.lineWidth = 2;
				c.beginPath();
				c.moveTo(p.x, p.y + p.r + 4);
				c.lineTo(p.x, top.y - top.r - 6);
				c.stroke();
				c.setLineDash([]);
				this.snowball(c, p.x, p.y, p.r, t, this.nextGolden());
				this.drawHanger(c, p.x, p.y - p.r);
			}
		}
		drawTexts(c, this.texts);
		c.restore();

		// the clouds drift past in front of the tower and the swinging ball
		this.fuji.drawClouds(c, vw, vh, fujiTop, cloudBase, t);

		label(c, String(this.score), vw / 2, 40, 42, COLORS.snow);
		if (this.streak > 1) label(c, `streak ×${this.streak}`, vw / 2, 72, 14, COLORS.gold);
	}

	/** A full moon high on the right, with a soft glow and a few faint marks. */
	private drawMoon(c: CanvasRenderingContext2D, vw: number) {
		const x = vw * 0.8;
		const y = 70;
		const glow = c.createRadialGradient(x, y, 10, x, y, 120);
		glow.addColorStop(0, 'rgba(230,238,255,.28)');
		glow.addColorStop(1, 'rgba(230,238,255,0)');
		c.fillStyle = glow;
		c.beginPath();
		c.arc(x, y, 120, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = '#f4f1e6';
		c.beginPath();
		c.arc(x, y, 22, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = 'rgba(200,196,180,.35)';
		for (const [dx, dy, r] of [[-6, -5, 5], [7, 4, 4], [-2, 9, 3]]) {
			c.beginPath();
			c.arc(x + dx, y + dy, r, 0, Math.PI * 2);
			c.fill();
		}
	}

	/**
	 * A curtain of aurora like a real one: thin vertical rays of green hanging from a folded lower edge, a faint pink glow
	 * above and a violet fringe along the bottom. Each ray is one stretched copy of a small gradient strip, so it stays cheap.
	 */
	private drawAurora(c: CanvasRenderingContext2D, vw: number, t: number) {
		if (!this.auroraRay) {
			const ray = document.createElement('canvas');
			ray.width = 1;
			ray.height = 256;
			const rc = ray.getContext('2d');
			if (!rc) return;
			const g = rc.createLinearGradient(0, 0, 0, 256);
			g.addColorStop(0, 'rgba(255,120,170,0)');
			g.addColorStop(0.35, 'rgba(255,120,170,.18)');
			g.addColorStop(0.62, 'rgba(120,235,170,.55)');
			g.addColorStop(0.9, 'rgba(150,255,195,1)');
			g.addColorStop(0.95, 'rgba(190,150,255,.7)');
			g.addColorStop(1, 'rgba(190,150,255,0)');
			rc.fillStyle = g;
			rc.fillRect(0, 0, 1, 256);
			this.auroraRay = ray;
		}
		const step = 3;
		for (let x = -step; x < vw + step; x += step) {
			const base = 215 + Math.sin(x / 260 + t * 0.12) * 34 + Math.sin(x / 97 - t * 0.21) * 12;
			const ray = 0.5 + 0.5 * Math.sin(x * 0.11 + t * 0.5 + Math.sin(x * 0.023 + t * 0.1) * 4);
			const glow = 0.55 + 0.45 * Math.sin(x / 180 - t * 0.18);
			const height = 175 * (0.75 + 0.35 * Math.sin(x / 140 + t * 0.15));
			c.globalAlpha = 0.75 * glow * (0.35 + 0.65 * ray * ray);
			c.drawImage(this.auroraRay, x, base - height, step + 0.6, height * 1.08);
		}
		c.globalAlpha = 1;
	}

	/** A tile of tiny light and dark specks, made once and repeated over the ground as a grain texture. */
	private groundGrain(c: CanvasRenderingContext2D) {
		if (this.grain && this.grainFor === c) return this.grain;
		const tile = document.createElement('canvas');
		tile.width = tile.height = 120;
		const g = tile.getContext('2d');
		if (!g) return null;
		for (let i = 0; i < 1400; i++) {
			const light = Math.random() < 0.55;
			g.fillStyle = light ? `rgba(236,244,255,${rand(0.06, 0.16).toFixed(3)})` : `rgba(120,130,148,${rand(0.06, 0.14).toFixed(3)})`;
			const s = Math.random() < 0.85 ? 1 : 2;
			g.fillRect(Math.floor(rand(0, 120)), Math.floor(rand(0, 120)), s, s);
		}
		this.grain = c.createPattern(tile, 'repeat');
		this.grainFor = c;
		return this.grain;
	}
}
