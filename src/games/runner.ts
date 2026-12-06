import {
	COLORS,
	FONT,
	Snowfall,
	clamp,
	drawTexts,
	ell,
	label,
	mod,
	rand,
	reduceMotion,
	rrect,
	updateTexts,
	type FloatText,
} from './draw';
import {
	drawDrift,
	drawIceBlock,
	drawLofiArt,
	drawLofiTree,
	drawPoles,
	drawSkis,
	drawSnowGlobe,
	drawSnowball,
	drawTrampoline,
	drawWhiteTree,
} from './lofi-art';
import { drawSuiCoin } from './sui-coin';
import { H, W, type Game, type GameHost, type GameState } from './types';

type ObjType = 'tree' | 'rock' | 'flake' | 'ice' | 'ramp' | 'roller' | 'shield' | 'magnet';

interface Obj {
	type: ObjType;
	x: number;
	y: number;
	s: number;
	vx: number;
	rot: number;
	used?: boolean;
	hit?: boolean;
	/** Moved by the coin magnet, so no longer where it was placed. */
	pulled?: boolean;
	/** Caught by the magnet: homes in on Lofi until collected, whatever happens next. */
	locked?: boolean;
	/** Seconds since it locked on; the pull speeds up over time so it always catches Lofi. */
	lock?: number;
	gone?: boolean;
}

interface Particle {
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	max: number;
	color: string;
	r: number;
}

/**
 * How much slope is visible below Lofi, in logical px, measured from the bottom of the window so every
 * screen size gets the same warning. With a full avalanche meter Lofi rides high (LOOK_SAFE ahead);
 * each hit lets the avalanche gain and Lofi sinks toward LOOK_DANGER, then climbs back as the meter refills.
 */
const LOOK_SAFE = 330;
const LOOK_DANGER = 180;
/** Coin size, and how close Lofi must pass to pick one up. */
const COIN_R = 9;
const COIN_REACH = 22;
/**
 * Coins sit on a tidy grid: rows COIN_DY apart, columns COIN_DX apart. Columns are closer than twice
 * Lofi's pickup reach, so riding the line between two columns collects both.
 */
const COIN_DX = 22;
const COIN_DY = 26;
/**
 * Distance Lofi must travel between coin blocks, for the original 360 wide view. Wider views divide it
 * by spanScale so coin blocks per area stay the same on every screen.
 */
const COIN_GAP = 420;
const grid = (cols: number, rows: number) => {
	const pts: (readonly [number, number])[] = [];
	for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) pts.push([(c - (cols - 1) / 2) * COIN_DX, r * COIN_DY]);
	return pts;
};
/** Coin blocks and how often each appears: columns, small blocks, and wide walls you pick a lane through. */
const COIN_PATTERNS: [(readonly [number, number])[], number][] = [
	[grid(2, 3), 3],
	[grid(3, 3), 2.5],
	[grid(3, 2), 2],
];
const COIN_WEIGHT = COIN_PATTERNS.reduce((a, [, w]) => a + w, 0);
const pickCoinPattern = () => {
	let r = Math.random() * COIN_WEIGHT;
	for (const [pts, w] of COIN_PATTERNS) if ((r -= w) <= 0) return pts;
	return COIN_PATTERNS[0][0];
};
/** Coins that follow a ramp, in line with it. */
const RAMP_COINS = [1, 2, 3].map((i) => [0, 60 + i * COIN_DY] as const);
const GAP_MAX = 170;
/** Extra space kept clear around every object when placing new ones. */
const PAD = 10;
const POINTS_FLAKE = 25;
const POINTS_JUMP = 50;
/** Air time at JUMP_REF_SPEED; faster riders fly longer, slower ones shorter. */
const AIR_TIME = 0.8;
const JUMP_REF_SPEED = 360;
const airTimeFor = (speed: number) => AIR_TIME * clamp(speed / JUMP_REF_SPEED, 0.75, 1.75);
/** How far the coin magnet reaches. */
const MAGNET_RANGE = 190;
/** Width of the spawn band in the original 360 wide game. Spawns scale with view width to keep the same density. */
const BASE_SPAN = W - 52;

/** Background bumps, tiled every W across the slope. */
const bumps = Array.from({ length: 18 }, () => ({ x: rand(0, W), y: rand(0, H + 80), w: rand(14, 34) }));

export class AvalancheRun implements Game {
	readonly id = 'runner' as const;
	state: GameState = 'idle';

	/** Player x in world space. The slope is endless sideways and the camera follows Lofi. */
	private px = 0;
	private camX = 0;
	private vw = W;
	private vh = H;
	private spawnCarry = 0;
	private vx = 0;
	private target: number | null = null;
	private keys = { left: false, right: false };
	private speed = 240;
	private t = 0;
	private dist = 0;
	private flakes = 0;
	private jumps = 0;
	private gap = 150;
	private objs: Obj[] = [];
	private trail: { x: number; y: number; air: boolean }[] = [];
	private parts: Particle[] = [];
	private texts: FloatText[] = [];
	private spawnD = 0;
	private nextSpawn = 90;
	private inv = 0;
	private shake = 0;
	private boost = 0;
	private magnet = 0;
	private shield = false;
	private air = 0;
	/** Length of the current jump, set from speed at take off. */
	private airMax = AIR_TIME;
	private squash = 0;
	private dying = 0;
	/** Current distance from Lofi to the bottom edge; eases toward lookTarget(). */
	private look = LOOK_SAFE;
	private lean = 0;
	private lastRamp = -999;
	/** Distance at the last coin block, so blocks come one at a time instead of in clusters. */
	private lastCoins = -999;
	private snow = new Snowfall();

	constructor(private host: GameHost) {
		this.reset();
	}

	score() {
		return Math.floor(this.dist / 20) + this.flakes * POINTS_FLAKE + this.jumps * POINTS_JUMP;
	}

	resize(w: number, h: number) {
		this.vw = w;
		this.vh = h;
	}

	/** Screen x of a world x. */
	private sx(x: number) {
		return x - this.camX + this.vw / 2;
	}

	/** Lofi's screen y: a fixed distance above the bottom edge. */
	private get py() {
		return this.vh - this.look;
	}

	/** Where Lofi should ride for the current avalanche gap. */
	private lookTarget() {
		return LOOK_DANGER + (LOOK_SAFE - LOOK_DANGER) * clamp(this.gap / GAP_MAX, 0, 1);
	}

	/** Visual footprint of an object as [left, top, right, bottom], matching how it is drawn. */
	private box(type: ObjType, x: number, y: number, s = 1): [number, number, number, number] {
		switch (type) {
			case 'tree':
				return [x - 20 * s, y - 50 * s, x + 20 * s, y + 6];
			case 'rock':
				return [x - 16 * s, y - 17 * s, x + 16 * s, y + 6];
			case 'roller':
				return [x - 18 * s, y - 36 * s, x + 18 * s, y + 4];
			case 'flake':
				// the drawn coin (radius 9 plus its bob), so tightly packed coin grids still fit
				return [x - 10, y - 28, x + 10, y - 8];
			case 'ice':
				return [x - 31, y - 14, x + 31, y + 14];
			case 'ramp':
				return [x - 35, y - 32, x + 35, y + 9];
			default:
				return [x - 20, y - 38, x + 20, y + 2];
		}
	}

	/** True when an object of this type fits at (x, y) without touching anything already on the slope. */
	private free(type: ObjType, x: number, y: number, s = 1) {
		const [a0, b0, a1, b1] = this.box(type, x, y, s);
		for (const o of this.objs) {
			if (o.gone) continue;
			const [c0, d0, c1, d1] = this.box(o.type, o.x, o.y, o.s);
			if (a0 - PAD < c1 && a1 + PAD > c0 && b0 - PAD < d1 && b1 + PAD > d0) return false;
		}
		return true;
	}

	/** Pick a random x in the spawn band where `fits` holds, or null after a few tries. */
	private findX(fits: (x: number) => boolean) {
		const half = this.vw / 2 + 40;
		for (let i = 0; i < 12; i++) {
			const x = this.camX + rand(-half, half);
			if (fits(x)) return x;
		}
		return null;
	}

	reset() {
		this.px = 0;
		this.camX = 0;
		this.spawnCarry = 0;
		this.vx = 0;
		this.target = null;
		this.speed = 240;
		this.t = 0;
		this.dist = 0;
		this.flakes = 0;
		this.jumps = 0;
		this.gap = 150;
		this.objs = [];
		this.trail = [];
		this.parts = [];
		this.texts = [];
		this.spawnD = 0;
		this.nextSpawn = 90;
		this.inv = 0;
		this.shake = 0;
		this.boost = 0;
		this.magnet = 0;
		this.shield = false;
		this.air = 0;
		this.squash = 0;
		this.dying = 0;
		this.look = this.lookTarget();
		this.lean = 0;
		this.lastRamp = -999;
		this.lastCoins = 0;
		const py = this.py;
		this.addCoins(0, py + 90, COIN_PATTERNS[0][0]);
		this.add('tree', -110, py + 160, 1.1);
		this.add('tree', 120, py + 240);
		this.add('rock', 70, py + 110);
		// scenery for the rest of the view, clear of the starting lane and of each other
		const half = this.vw / 2 + 40;
		const n = Math.round(((this.vw + 80) * (this.look + 60)) / (BASE_SPAN * 180)) * 2;
		for (let i = 0; i < n; i++) {
			const x = rand(-half, half);
			const y = rand(py + 60, this.vh + 60);
			if (Math.abs(x) < 150 && y < py + 280) continue;
			const tree = Math.random() < 0.7;
			const s = tree ? rand(0.9, 1.25) : rand(0.8, 1.2);
			if (this.free(tree ? 'tree' : 'rock', x, y, s)) this.add(tree ? 'tree' : 'rock', x, y, s);
		}
	}

	start() {
		// the menu shows a freshly built world that never updates while idle: play that one instead of rolling a new one
		if (this.state !== 'idle') this.reset();
		this.state = 'play';
	}

	private add(type: ObjType, x: number, y: number, s = 1, vx = 0, rot = rand(0, 6)) {
		this.objs.push({ type, x, y, s, vx, rot });
	}

	/** Lay coins on evenly spaced points; the phase steps along the pattern so a shimmer ripples through it. */
	private addCoins(x: number, y: number, pts: (readonly [number, number])[]) {
		const phase = rand(0, 6);
		// the shimmer travels down the rows, so a whole row bobs and glints together
		pts.forEach(([dx, dy]) => this.add('flake', x + dx, y + dy, 1, 0, phase + (dy / COIN_DY) * 0.55 + dx * 0.002));
	}

	private text(txt: string, x: number, y: number, col: string, size = 18) {
		this.texts.push({ txt, x, y, col, life: 0.9, size });
	}

	private burst(x: number, y: number, color: string, n: number, speed = 120) {
		if (reduceMotion) n = Math.ceil(n / 3);
		for (let i = 0; i < n; i++) {
			const a = rand(0, Math.PI * 2);
			const v = rand(speed * 0.3, speed);
			this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5, max: 0.5, color, r: rand(1.5, 3.5) });
		}
	}

	private spawn() {
		const t = this.t;
		const table: [ObjType | 'line', number][] = [
			['tree', 34],
			['rock', 14],
			['line', 26],
			['ice', 5],
			['ramp', t > 6 && this.dist - this.lastRamp > 900 / this.spanScale() ? 7 : 0],
			// rollers always start near Lofi's lane, so keep their rate per second the same on every width
			['roller', t > 14 ? (6 + Math.min(10, t / 6)) / this.spanScale() : 0],
			['shield', t > 10 && !this.shield ? 2.5 : 0],
			['magnet', t > 5 && this.magnet <= 0 ? 2.5 : 0],
		];
		const total = table.reduce((a, [, w]) => a + w, 0);
		let r = Math.random() * total;
		let pick: ObjType | 'line' = 'tree';
		for (const [k, w] of table) {
			if ((r -= w) <= 0) {
				pick = k;
				break;
			}
		}
		// everything is placed only where it fits, so nothing overlaps; if no spot is free this turn, skip it
		const y = this.vh + 50;
		if (pick === 'line') {
			// one coin block at a time: too soon after the last one, this spawn simply places nothing
			if (this.dist - this.lastCoins < COIN_GAP / this.spanScale()) return;
			const pts = pickCoinPattern();
			const x = this.findX((x) => pts.every(([dx, dy]) => this.free('flake', x + dx, y + dy)));
			if (x != null) {
				this.lastCoins = this.dist;
				this.addCoins(x, y, pts);
			}
		} else if (pick === 'tree' || pick === 'rock') {
			const s = pick === 'tree' ? rand(0.9, 1.25) : rand(0.8, 1.2);
			const x = this.findX((x) => this.free(pick, x, y, s));
			if (x != null) this.add(pick, x, y, s);
		} else if (pick === 'roller') {
			const fromLeft = Math.random() < 0.5;
			// the original 360 wide game launched rollers just past its edges, 200px from Lofi;
			// on wider screens they start the same distance away and roll in from below
			const edge = Math.min(this.vw / 2, 200) + 20;
			const x = this.camX + (fromLeft ? -edge : edge);
			const s = rand(0.9, 1.2);
			const ry = [0, 30, 60, 90].map((d) => y + d).find((yy) => this.free('roller', x, yy, s));
			if (ry != null) this.add('roller', x, ry, s, (fromLeft ? 1 : -1) * rand(60, 110));
		} else if (pick === 'ramp') {
			// a ramp is followed by a short straight run of coins lined up with it
			const trail = RAMP_COINS.map(([dx, dy]) => [dx, dy] as const);
			const x = this.findX((x) => this.free('ramp', x, y) && trail.every(([dx, dy]) => this.free('flake', x + dx, y + dy)));
			if (x != null) {
				this.lastRamp = this.dist;
				this.add('ramp', x, y);
				this.addCoins(x, y, trail);
			}
		} else {
			const x = this.findX((x) => this.free(pick, x, y));
			if (x != null) this.add(pick, x, y);
		}
	}

	/** How many original width spawn bands fit across the current view. */
	private spanScale() {
		return Math.max(1, (this.vw + 80) / BASE_SPAN);
	}

	update(dt: number) {
		if (this.state !== 'play' && this.state !== 'ending') return;
		const sfx = this.host.sfx;
		this.t += dt;
		if (this.boost > 0) this.boost -= dt;
		if (this.magnet > 0) this.magnet -= dt;
		if (this.squash > 0) this.squash = Math.max(0, this.squash - dt * 4);
		// the slope speeds up gently, reaching top speed after about 70 s; the avalanche ramps the same way
		// so the chase stays balanced (it only gains on Lofi after hits)
		const base = Math.min(540, 240 + this.t * 4.3);
		this.speed += (base + (this.boost > 0 ? 150 : 0) - this.speed) * Math.min(1, dt * 1.2);
		const aval = Math.min(500, 200 + this.t * 4);

		if (this.dying > 0) {
			this.dying -= dt;
			this.gap -= 480 * dt;
			this.speed *= 1 - dt * 3;
			if (this.dying <= 0) {
				this.finish();
				return;
			}
		} else {
			this.gap = Math.min(GAP_MAX, this.gap + (this.speed - aval) * dt * 0.3);
			if (this.gap <= 0) {
				this.gap = 0;
				this.dying = 0.8;
				this.state = 'ending';
				this.text('Caught!', this.px, this.py - 80, COLORS.ember, 22);
				sfx.over();
			}
		}

		// hits drag Lofi down the screen toward the avalanche; regaining ground lifts Lofi back up slowly
		const lookTo = this.lookTarget();
		this.look += (lookTo - this.look) * Math.min(1, dt * (lookTo < this.look ? 2.5 : 0.6));

		// steering
		if (this.dying <= 0) {
			// pointer steering works like a joystick: hold left or right of Lofi to carve that way
			if (this.target != null) this.vx = clamp((this.target - this.sx(this.px)) * 9, -400, 400);
			else {
				const steer = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
				this.vx += (steer * 340 - this.vx) * Math.min(1, dt * 10);
			}
		} else this.vx *= 0.9;
		this.px += this.vx * dt;
		this.camX += (this.px - this.camX) * Math.min(1, dt * 5);
		this.lean += (clamp(this.vx / 400, -1, 1) * 0.35 - this.lean) * Math.min(1, dt * 12);

		// air time
		if (this.air > 0) {
			this.air -= dt;
			if (this.air <= 0) {
				this.air = 0;
				this.jumps++;
				this.squash = 1;
				this.text(`+${POINTS_JUMP} Big air!`, this.px, this.py - 90, COLORS.lofi);
				this.burst(this.px, this.py, '#ffffff', 14, 140);
				sfx.land();
			}
		}

		// scroll world
		const dy = this.speed * dt;
		this.dist += dy;
		for (const o of this.objs) {
			// a coin the magnet has caught is locked on: it flies to Lofi and no longer scrolls with the slope
			if (o.locked) {
				const dx = this.px - o.x;
				const dyy = this.py - 18 - o.y;
				const d = Math.hypot(dx, dyy);
				o.lock = (o.lock ?? 0) + dt;
				const step = Math.min(d, (380 + o.lock * 900) * dt);
				if (d > 0.5) {
					o.x += (dx / d) * step;
					o.y += (dyy / d) * step;
				}
				continue;
			}
			o.y -= dy;
			if (o.type === 'roller') {
				o.x += o.vx * dt;
				o.rot += (o.vx * dt) / 18;
			}
			// the magnet only pulls coins still ahead of Lofi; ones already passed would bunch up behind
			// once caught it stays locked on, even after the magnet runs out or Lofi steers away
			if (o.type === 'flake' && this.magnet > 0 && o.y > this.py - 30) {
				if (Math.hypot(this.px - o.x, this.py - 18 - o.y) < MAGNET_RANGE) {
					o.locked = true;
					o.pulled = true;
				}
			}
		}
		// a roller that hits a tree or rock bursts into powder instead of rolling through it
		for (const o of this.objs) {
			if (o.type !== 'roller' || o.gone) continue;
			for (const b of this.objs) {
				if ((b.type !== 'tree' && b.type !== 'rock') || b.gone) continue;
				if (Math.abs(b.x - o.x) < 15 * o.s + 13 * b.s && Math.abs(b.y - o.y) < 12) {
					o.gone = true;
					this.burst(o.x, o.y - 16 * o.s, '#ffffff', 12, 120);
					break;
				}
			}
		}
		for (const p of this.trail) p.y -= dy;
		this.trail.push({ x: this.px, y: this.py, air: this.air > 0 });
		this.trail = this.trail.filter((p) => p.y > -20).slice(-240);
		const keep = this.vw / 2 + 120;
		this.objs = this.objs.filter((o) => o.y > -80 && !o.gone && Math.abs(o.x - this.camX) < keep);

		if (Math.abs(this.vx) > 150 && this.air <= 0 && !reduceMotion) {
			this.parts.push({
				x: this.px - Math.sign(this.vx) * 20,
				y: this.py,
				vx: -this.vx * 0.3 + rand(-30, 30),
				vy: rand(-90, -30),
				life: 0.45,
				max: 0.45,
				color: '#ffffff',
				r: 3,
			});
		}
		for (const p of this.parts) {
			p.x += p.vx * dt;
			p.y += (p.vy - this.speed * 0.2) * dt;
			p.life -= dt;
		}
		this.parts = this.parts.filter((p) => p.life > 0);

		this.spawnD += dy;
		if (this.spawnD >= this.nextSpawn) {
			this.spawnD = 0;
			// sparse like Edge Surf: open water between small groups, tightening slowly over a run
			this.nextSpawn = rand(105, 175) * Math.max(0.65, 1 - this.t / 150);
			// wider views spawn more objects so the density per area matches the original game
			this.spawnCarry += this.spanScale();
			while (this.spawnCarry >= 1) {
				this.spawnCarry -= 1;
				this.spawn();
			}
		}
		if (this.inv > 0) this.inv -= dt;
		if (this.shake > 0) this.shake -= dt;

		if (this.dying <= 0) this.collide();
		this.texts = updateTexts(this.texts, dt);
	}

	private collide() {
		const sfx = this.host.sfx;
		for (const o of this.objs) {
			const dx = o.x - this.px;
			const dy = o.y - this.py;
			switch (o.type) {
				case 'flake':
					if (dx * dx + (dy + 18) * (dy + 18) < COIN_REACH * COIN_REACH) {
						o.gone = true;
						this.flakes++;
						this.gap = Math.min(GAP_MAX, this.gap + 3);
						this.text(`+${POINTS_FLAKE}`, o.x, o.y - 24, COLORS.lofi);
						this.burst(o.x, o.y - 18, '#9ad6ff', 7, 95);
						sfx.flake();
					}
					break;
				case 'ice':
					if (!o.used && Math.abs(dx) < 28 && Math.abs(dy) < 14) {
						o.used = true;
						this.boost = 1.6;
						this.text('Boost!', this.px, this.py - 80, COLORS.lofi);
						sfx.boost();
					}
					break;
				case 'ramp':
					if (!o.used && this.air <= 0 && Math.abs(dx) < 30 && Math.abs(dy) < 14) {
						o.used = true;
						// the faster Lofi hits the trampoline, the longer the jump
						this.airMax = airTimeFor(this.speed);
						this.air = this.airMax;
						sfx.jump();
					}
					break;
				case 'shield':
					if (dx * dx + (dy + 16) * (dy + 16) < 26 * 26) {
						o.gone = true;
						this.shield = true;
						this.text('Ice shield!', this.px, this.py - 80, COLORS.lofi);
						sfx.shield();
					}
					break;
				case 'magnet':
					if (dx * dx + (dy + 16) * (dy + 16) < 26 * 26) {
						o.gone = true;
						this.magnet = 7;
						this.text('Coin magnet!', this.px, this.py - 80, COLORS.gold);
						sfx.shield();
					}
					break;
				default: {
					if (o.hit || this.inv > 0 || this.air > 0) break;
					const rr = (o.type === 'tree' ? 13 : o.type === 'roller' ? 16 : 12) * o.s + 11;
					const cy = o.type === 'roller' ? dy + 14 : dy;
					if (dx * dx + cy * cy < rr * rr) {
						o.hit = true;
						if (this.shield) {
							this.shield = false;
							this.inv = 0.8;
							this.text('Shield saved you!', this.px, this.py - 80, COLORS.lofi, 16);
							this.burst(this.px, this.py - 40, COLORS.ice, 16, 160);
							sfx.shieldBreak();
							break;
						}
						const big = o.type !== 'rock';
						this.inv = 1;
						this.shake = 0.35;
						this.speed *= big ? 0.4 : 0.65;
						this.gap -= big ? 28 : 14;
						this.text(big ? 'Oof!' : 'Bonk!', this.px, this.py - 80, COLORS.ember, 20);
						this.burst(this.px, this.py - 20, '#ffffff', 12, 120);
						sfx.hit();
					}
				}
			}
		}
	}

	private finish() {
		this.state = 'over';
		const meters = Math.floor(this.dist / 20);
		this.host.onOver({
			game: this.id,
			score: this.score(),
			durationMs: Math.round(this.t * 1000),
			headline: 'The avalanche caught Lofi',
			stats: [
				{ label: 'Distance', value: `${meters} m` },
				{ label: 'Sui coins', value: String(this.flakes) },
				{ label: 'Big air', value: String(this.jumps) },
				{ label: 'Time', value: `${this.t.toFixed(1)} s` },
			],
		});
	}

	// ---------- input ----------
	pointerDown(x: number) {
		this.target = x;
	}
	pointerMove(x: number) {
		if (this.target != null) this.target = x;
	}
	pointerUp() {
		this.target = null;
	}
	keyDown(key: string) {
		if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
			this.keys.left = true;
			return true;
		}
		if (key === 'ArrowRight' || key === 'd' || key === 'D') {
			this.keys.right = true;
			return true;
		}
		return false;
	}
	keyUp(key: string) {
		if (key === 'ArrowLeft' || key === 'a' || key === 'A') this.keys.left = false;
		if (key === 'ArrowRight' || key === 'd' || key === 'D') this.keys.right = false;
	}
	releaseInput() {
		this.keys.left = this.keys.right = false;
		this.target = null;
	}

	// ---------- drawing ----------
	private drawObj(c: CanvasRenderingContext2D, o: Obj, t: number) {
		switch (o.type) {
			case 'tree':
				// a mix of green pines and snow buried white ones (about 2 in 5 are white)
				if (o.rot % 1 < 0.4) drawWhiteTree(c, o.x, o.y, o.s, o.hit);
				else drawLofiTree(c, o.x, o.y, o.s, o.hit);
				break;
			case 'rock':
				// rocks are drawn as ice blocks in the Lofi art style; same footprint and hit area
				drawIceBlock(c, o.x, o.y, o.s, o.rot);
				break;
			case 'roller':
				drawSnowball(c, o.x, o.y, 17 * o.s, o.rot, Math.sign(o.vx) || 1);
				break;
			case 'flake':
				// collectibles are Sui ice coins; same spot and pickup radius as the old golden flakes
				drawSuiCoin(c, o.x, o.y - 18 + Math.sin(t * 4 + o.rot) * 1.2, COIN_R, t, o.rot);
				break;
			case 'ice':
				c.save();
				c.globalAlpha = o.used ? 0.45 : 1;
				c.fillStyle = '#bfe8ff';
				ell(c, o.x, o.y, 30, 13);
				c.strokeStyle = '#7cc4f0';
				c.lineWidth = 2;
				c.beginPath();
				c.ellipse(o.x, o.y, 30, 13, 0, 0, Math.PI * 2);
				c.stroke();
				c.strokeStyle = 'rgba(255,255,255,.9)';
				c.beginPath();
				c.moveTo(o.x - 14, o.y - 3);
				c.lineTo(o.x - 4, o.y - 7);
				c.moveTo(o.x + 2, o.y + 4);
				c.lineTo(o.x + 14, o.y - 1);
				c.stroke();
				c.restore();
				break;
			case 'ramp':
				// the jump pad is a trampoline; its mat dips once Lofi has bounced on it
				drawTrampoline(c, o.x, o.y, t, !!o.used, o.rot);
				break;
			case 'shield': {
				const y = o.y - 16 + Math.sin(t * 4 + o.rot) * 3;
				c.fillStyle = 'rgba(98,182,255,.25)';
				ell(c, o.x, y, 20, 20);
				this.drawShieldIcon(c, o.x, y, 1);
				break;
			}
			case 'magnet': {
				// the coin magnet is a snow globe with a swirling coin vortex
				const y = o.y - 18 + Math.sin(t * 4 + o.rot) * 3;
				c.fillStyle = 'rgba(185,166,255,.3)';
				ell(c, o.x, y, 20, 20);
				drawSnowGlobe(c, o.x, y, 1.15, t + o.rot);
				break;
			}
		}
	}

	/** The ice shield gem: a blue hexagon with a shine. Used for the pickup and over Lofi's head. */
	private drawShieldIcon(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
		c.beginPath();
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
			const px = x + Math.cos(a) * 13 * s;
			const py = y + Math.sin(a) * 13 * s;
			if (i === 0) c.moveTo(px, py);
			else c.lineTo(px, py);
		}
		c.closePath();
		c.fillStyle = COLORS.lofi;
		c.fill();
		c.strokeStyle = COLORS.outline;
		c.lineWidth = 2 * s;
		c.stroke();
		c.fillStyle = '#ffffff';
		ell(c, x - 3 * s, y - 4 * s, 4 * s, 3 * s);
	}

	draw(c: CanvasRenderingContext2D, t: number, dt: number) {
		const vw = this.vw;
		const vh = this.vh;
		c.save();
		if (this.shake > 0 && !reduceMotion) c.translate(rand(-4, 4), rand(-4, 4));
		const g = c.createLinearGradient(0, 0, 0, vh);
		g.addColorStop(0, '#dde9f8');
		g.addColorStop(1, '#f7fbff');
		c.fillStyle = g;
		c.fillRect(-10, -10, vw + 20, vh + 20);
		const shift = mod(vw / 2 - this.camX, W);
		for (let ox = shift - W; ox < vw + W; ox += W) {
			// every other bump becomes a drift; all of them reads as clutter
			for (let i = 0; i < bumps.length; i += 2) {
				const b = bumps[i];
				const y = mod(b.y - this.dist, vh + 80) - 40;
				drawDrift(c, ox + b.x, y, b.w);
			}
		}

		// world layer: everything that lives on the slope
		c.save();
		c.translate(vw / 2 - this.camX, 0);
		if (this.trail.length > 1) {
			c.strokeStyle = 'rgba(120,160,210,.45)';
			c.lineWidth = 3;
			c.lineCap = 'round';
			for (const off of [-7, 7]) {
				c.beginPath();
				let drawing = false;
				for (const p of this.trail) {
					if (p.air) {
						drawing = false;
						continue;
					}
					if (!drawing) c.moveTo(p.x + off, p.y);
					else c.lineTo(p.x + off, p.y);
					drawing = true;
				}
				c.stroke();
			}
		}

		const sorted = this.objs.slice().sort((a, b) => a.y - b.y);
		for (const o of sorted) if (o.y <= this.py) this.drawObj(c, o, t);

		for (const p of this.parts) {
			c.globalAlpha = p.life / p.max;
			c.fillStyle = p.color;
			ell(c, p.x, p.y, p.r, p.r);
		}
		c.globalAlpha = 1;

		// Lofi on green skis
		// longer jumps also fly higher
		const lift = this.air > 0 ? Math.sin((1 - this.air / this.airMax) * Math.PI) * 46 * Math.sqrt(this.airMax / AIR_TIME) : 0;
		const blink = this.inv > 0 && Math.floor(t * 14) % 2 === 1;
		const tilt = this.lean + (this.air > 0 ? Math.sin(t * 10) * 0.15 : 0);
		c.fillStyle = 'rgba(20,45,90,.22)';
		ell(c, this.px, this.py + 2, 24 - lift * 0.2, 7 - lift * 0.05);
		c.save();
		c.globalAlpha = blink ? 0.45 : 1;
		drawSkis(c, this.px, this.py - lift, tilt, this.air > 0);
		c.restore();
		drawLofiArt(c, this.px, this.py - 3 - lift, 0.62, {
			t,
			lean: this.lean,
			arms: this.air > 0 ? 0.8 : this.inv > 0.5 ? 0.4 : 0.1,
			bob: this.state === 'play',
			flip: this.vx < -60,
			squash: this.squash,
			shadow: false,
			alpha: blink ? 0.45 : 1,
		});
		c.save();
		c.globalAlpha = blink ? 0.45 : 1;
		drawPoles(c, this.px, this.py - 3 - lift, 1, this.lean, this.air > 0 ? 1 : 0);
		c.restore();
		// active power ups ride above Lofi's head, side by side when both are on;
		// the magnet's globe blinks in its last 2 seconds
		const ups: ((x: number, y: number) => void)[] = [];
		// same order as the labels in the top bar; a blinking globe keeps its slot, so the shield doesn't jump
		if (this.magnet > 0) ups.push((x, y) => (this.magnet > 2 || Math.floor(t * 8) % 2 === 0) && drawSnowGlobe(c, x, y, 0.9, t));
		if (this.shield) ups.push((x, y) => this.drawShieldIcon(c, x, y, 0.85));
		const headY = this.py - 88 - lift + (reduceMotion ? 0 : Math.sin(t * 3) * 1.5);
		ups.forEach((d, i) => d(this.px + (i - (ups.length - 1) / 2) * 26, headY));
		c.save();
		c.strokeStyle = 'rgba(155,134,255,.45)';
		c.lineWidth = 2;
		c.lineCap = 'round';
		for (const o of this.objs) {
			if (!o.locked || o.gone) continue;
			const dx = this.px - o.x;
			const dyy = this.py - 18 - o.y;
			const d = Math.hypot(dx, dyy);
			if (d < 4) continue;
			c.beginPath();
			c.moveTo(o.x, o.y - 18);
			c.lineTo(o.x - (dx / d) * 14, o.y - 18 - (dyy / d) * 14);
			c.stroke();
		}
		c.restore();

		for (const o of sorted) if (o.y > this.py) this.drawObj(c, o, t);
		c.restore();
		this.snow.draw(c, t, dt, this.state === 'play' ? -this.speed * 0.45 : 0, 'rgba(160,190,230,.7)', vw, vh);

		// the avalanche spans the whole window
		// a full meter keeps the avalanche at the top edge; an empty one has it right on Lofi's heels,
		// and when Lofi is caught it keeps rolling down until it covers the whole screen
		const k = Math.max(0, vh - LOOK_SAFE - 110) / GAP_MAX;
		const front = this.py - 80 - (this.gap > 0 ? this.gap * k : this.gap);
		const ag = c.createLinearGradient(0, 0, 0, Math.max(1, front));
		ag.addColorStop(0, '#c9d9ee');
		ag.addColorStop(1, '#ffffff');
		c.fillStyle = ag;
		c.fillRect(-10, -10, vw + 20, front + 10);
		const roll = reduceMotion ? 0 : (t * 45) % 30;
		const lumps = Math.ceil(vw / 30) + 2;
		for (let i = -1; i < lumps; i++) {
			const x = i * 30 + roll;
			const r = 24 + Math.sin(t * 4 + i * 1.3) * 6;
			c.fillStyle = '#c7d7ec';
			ell(c, x, front + 6, r, r * 0.8);
		}
		for (let i = -1; i < lumps; i++) {
			const x = i * 30 + roll - 12;
			const r = 21 + Math.cos(t * 5 + i * 1.7) * 5;
			c.fillStyle = '#ffffff';
			ell(c, x, front - 2, r, r * 0.8);
		}
		if (this.gap < 60 && this.state === 'play') {
			c.fillStyle = `rgba(255,90,60,${(1 - this.gap / 60) * 0.2 * (0.6 + 0.4 * Math.sin(t * 10))})`;
			c.fillRect(-10, -10, vw + 20, vh + 20);
		}
		c.save();
		c.translate(vw / 2 - this.camX, 0);
		drawTexts(c, this.texts);
		c.restore();
		c.restore();

		this.drawHud(c, t);
	}

	/** Compact HUD pinned to the top centre of the window. */
	private drawHud(c: CanvasRenderingContext2D, t: number) {
		const cx = this.vw / 2;
		const top = 12;
		const w = 300;
		c.fillStyle = 'rgba(12,26,51,.84)';
		rrect(c, cx - w / 2, top, w, 40, 12);
		c.fill();
		label(c, String(this.score()), cx - w / 2 + 14, top + 20, 20, COLORS.snow, 'left', null);
		c.font = `600 11px ${FONT}`;
		c.fillStyle = '#93abcd';
		c.textAlign = 'center';
		c.textBaseline = 'alphabetic';
		c.fillText('AVALANCHE', cx, top + 15);
		const pct = clamp(this.gap / GAP_MAX, 0, 1);
		c.fillStyle = COLORS.night2;
		rrect(c, cx - 60, top + 21, 120, 9, 4.5);
		c.fill();
		c.fillStyle = pct > 0.5 ? '#7fe0b0' : pct > 0.25 ? COLORS.gold : COLORS.ember;
		if (pct > 0) {
			rrect(c, cx - 60, top + 21, Math.max(9, 120 * pct), 9, 4.5);
			c.fill();
		}
		// coin count with a small coin icon
		const right = cx + w / 2 - 14;
		label(c, String(this.flakes), right, top + 20, 17, COLORS.snow, 'right', null);
		drawSuiCoin(c, right - c.measureText(String(this.flakes)).width - 12, top + 20, 8, t, 1);
		// active power ups, just under the HUD
		const ups: [string, string][] = [];
		if (this.magnet > 0) ups.push([`MAGNET ${Math.ceil(this.magnet)}`, COLORS.gold]);
		if (this.shield) ups.push(['SHIELD', COLORS.lofi]);
		ups.forEach(([txt, col], i) => label(c, txt, cx + (i - (ups.length - 1) / 2) * 100, top + 58, 13, col));
	}
}
