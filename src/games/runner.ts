import {
	COLORS,
	clamp,
	drawTexts,
	ell,
	label,
	mod,
	rand,
	reduceMotion,
	rrect,
	showsScore,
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
	drawSnowball,
	drawTrampoline,
	drawWhiteTree,
	lofiFoot,
} from './lofi-art';
import { H, W, type Game, type GameHost, type GameState } from './types';

type ObjType = 'tree' | 'rock' | 'ice' | 'ramp' | 'roller' | 'shield';

interface Obj {
	type: ObjType;
	x: number;
	y: number;
	s: number;
	vx: number;
	rot: number;
	used?: boolean;
	hit?: boolean;
	/** Seconds left of the shake after Lofi crashes into it. */
	shakeT?: number;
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
const GAP_MAX = 170;
/** How long Lofi stumbles after a crash. */
const STUMBLE = 0.8;
/** Lofi's drawing scale on the slope. */
const LOFI_SCALE = 0.62;
/** Extra space kept clear around every object when placing new ones. */
const PAD = 10;
const POINTS_JUMP = 50;
/** Air time at JUMP_REF_SPEED; faster riders fly longer, slower ones shorter. */
const AIR_TIME = 0.8;
const JUMP_REF_SPEED = 360;
const airTimeFor = (speed: number) => AIR_TIME * clamp(speed / JUMP_REF_SPEED, 0.75, 1.75);
/** How fast the slope carries Lofi after t seconds. It speeds up gently and reaches top speed after about 70 s. */
export const slopeSpeed = (t: number) => Math.min(540, 240 + t * 4.3);
/** How fast the avalanche chases. It ramps with the slope but always stays slower: it only catches players who keep getting hit. */
export const avalancheSpeed = (t: number) => Math.min(500, 200 + t * 4);
/** Width of the spawn band in the original 360 wide game. Spawns scale with view width to keep the same density. */
const BASE_SPAN = W - 52;

/** Soft shaded hollows on the slope, tiled every W across and scrolling with it. */
/** Soft snow patches on the slope, the same as the Snowball Stack ground: position, and size. */
const PATCHES = Array.from({ length: 6 }, () => ({ x: rand(0, W), y: rand(0, H + 300), size: rand(16, 28) }));
/** Faint downhill streaks in the snow; they stretch as the run speeds up. */
const STREAKS = Array.from({ length: 10 }, () => ({ x: rand(0, W), y: rand(0, H + 200), len: rand(0.7, 1) }));

/** Background bumps, tiled every W across the slope. */
const bumps = Array.from({ length: 18 }, () => ({ x: rand(0, W), y: rand(0, H + 80), w: rand(14, 34) }));

export class AvalancheRun implements Game {
	readonly id = 'runner' as const;
	readonly snowy = true;
	state: GameState = 'idle';

	/** Player x in world space. The slope is endless sideways and the camera follows Lofi. */
	private px = 0;
	private camX = 0;
	private vw = W;
	private vh = H;
	private foot = 0;
	private spawnCarry = 0;
	private vx = 0;
	private target: number | null = null;
	private keys = { left: false, right: false };
	private speed = 240;
	private t = 0;
	private dist = 0;
	private jumps = 0;
	private gap = 150;
	private objs: Obj[] = [];
	private trail: { x: number; y: number; air: boolean }[] = [];
	private parts: Particle[] = [];
	private texts: FloatText[] = [];
	private spawnD = 0;
	private nextSpawn = 90;
	private inv = 0;
	/** Seconds left of Lofi's stumble after a crash: knocked sideways, wobbling, no steering at first. */
	private stumble = 0;
	/** A split second freeze on impact, so the crash lands. */
	private hitPause = 0;
	private shake = 0;
	private boost = 0;
	private shield = false;
	private air = 0;
	/** Length of the current jump, set from speed at take off. */
	private airMax = AIR_TIME;
	private squash = 0;
	private dying = 0;
	/** Current distance from Lofi to the bottom edge; eases toward lookTarget(). */
	private look = LOOK_SAFE;
	private lean = 0;
	/** How low Lofi crouches on the skis (0..1) and which arm is out for balance (-1 left .. 1 right). */
	private crouch = 0.25;
	private reach = 0;
	private lastRamp = -999;
	/** The slope's snow grain texture, and the canvas it was made for. */
	private grain: CanvasPattern | null = null;
	private grainFor: CanvasRenderingContext2D | null = null;

	constructor(private host: GameHost) {
		this.reset();
	}

	score() {
		return Math.floor(this.dist / 20) + this.jumps * POINTS_JUMP;
	}

	resize(w: number, h: number, foot = 0) {
		this.vw = w;
		this.vh = h;
		this.foot = foot;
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
		this.jumps = 0;
		this.gap = 150;
		this.objs = [];
		this.trail = [];
		this.parts = [];
		this.texts = [];
		this.spawnD = 0;
		this.nextSpawn = 90;
		this.inv = 0;
		this.stumble = 0;
		this.hitPause = 0;
		this.shake = 0;
		this.boost = 0;
		this.shield = false;
		this.air = 0;
		this.squash = 0;
		this.dying = 0;
		this.look = this.lookTarget();
		this.lean = 0;
		this.crouch = 0.25;
		this.reach = 0;
		this.lastRamp = -999;
		const py = this.py;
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
		const table: [ObjType | 'gap', number][] = [
			['tree', 34],
			['rock', 14],
			// a turn that places nothing, so the slope keeps the same open spacing it had with coin blocks
			['gap', 26],
			['ice', 5],
			['ramp', t > 6 && this.dist - this.lastRamp > 900 / this.spanScale() ? 7 : 0],
			// rollers always start near Lofi's lane, so keep their rate per second the same on every width
			['roller', t > 14 ? (6 + Math.min(10, t / 6)) / this.spanScale() : 0],
			['shield', t > 10 && !this.shield ? 2.5 : 0],
		];
		const total = table.reduce((a, [, w]) => a + w, 0);
		let r = Math.random() * total;
		let pick: ObjType | 'gap' = 'tree';
		for (const [k, w] of table) {
			if ((r -= w) <= 0) {
				pick = k;
				break;
			}
		}
		// everything is placed only where it fits, so nothing overlaps; if no spot is free this turn, skip it
		const y = this.vh + 50;
		if (pick === 'gap') return;
		if (pick === 'tree' || pick === 'rock') {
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
			const x = this.findX((x) => this.free('ramp', x, y));
			if (x != null) {
				this.lastRamp = this.dist;
				this.add('ramp', x, y);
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
		if (this.hitPause > 0) {
			this.hitPause -= dt;
			return;
		}
		const sfx = this.host.sfx;
		this.t += dt;
		if (this.stumble > 0) this.stumble = Math.max(0, this.stumble - dt);
		if (this.boost > 0) this.boost -= dt;
		if (this.squash > 0) this.squash = Math.max(0, this.squash - dt * 4);
		const base = slopeSpeed(this.t);
		this.speed += (base + (this.boost > 0 ? 150 : 0) - this.speed) * Math.min(1, dt * 1.2);
		const aval = avalancheSpeed(this.t);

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
				sfx.over();
			}
		}

		// hits drag Lofi down the screen toward the avalanche; regaining ground lifts Lofi back up slowly
		const lookTo = this.lookTarget();
		this.look += (lookTo - this.look) * Math.min(1, dt * (lookTo < this.look ? 2.5 : 0.6));

		// steering
		if (this.stumble > STUMBLE - 0.35) {
			// just knocked: the push away from the obstacle plays out before steering comes back
			this.vx *= 1 - Math.min(1, dt * 3);
		} else if (this.dying <= 0) {
			// pointer steering works like a joystick: hold left or right of Lofi to carve that way
			if (this.target != null) this.vx = clamp((this.target - this.sx(this.px)) * 9, -400, 400);
			else {
				const steer = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
				this.vx += (steer * 340 - this.vx) * Math.min(1, dt * 10);
			}
		} else this.vx *= 0.9;
		this.px += this.vx * dt;
		this.camX += (this.px - this.camX) * Math.min(1, dt * 5);
		const turn = clamp(this.vx / 400, -1, 1);
		this.lean += (turn * 0.35 - this.lean) * Math.min(1, dt * 12);
		// knees bend deeper in hard turns, tuck right down on a boost and pull up in the air;
		// the outside arm swings out for balance as Lofi carves
		const crouchTo = this.air > 0 ? 0.55 : this.boost > 0 ? 0.95 : 0.25 + Math.abs(turn) * 0.35;
		this.crouch += (crouchTo - this.crouch) * Math.min(1, dt * 8);
		this.reach += (-turn * 0.7 - this.reach) * Math.min(1, dt * 8);

		// air time
		if (this.air > 0) {
			this.air -= dt;
			if (this.air <= 0) {
				this.air = 0;
				this.jumps++;
				this.squash = 1;
				this.text(`+${POINTS_JUMP} Big air!`, this.px, this.py - 90, COLORS.lofi);
				this.burst(this.px, this.py, '#ffffff', 10, 80);
				sfx.land();
			}
		}

		// scroll world
		const dy = this.speed * dt;
		this.dist += dy;
		for (const o of this.objs) {
			o.y -= dy;
			if (o.shakeT) o.shakeT = Math.max(0, o.shakeT - dt);
			if (o.type === 'roller') {
				o.x += o.vx * dt;
				o.rot += (o.vx * dt) / 18;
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
				vx: -this.vx * 0.15 + rand(-15, 15),
				vy: rand(-45, -15),
				life: 0.6,
				max: 0.6,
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
						this.stumble = STUMBLE;
						if (!reduceMotion) this.hitPause = 0.07;
						// knocked away from whatever Lofi hit
						const away = -Math.sign(dx) || (Math.random() < 0.5 ? -1 : 1);
						this.vx = away * (big ? 260 : 190);
						this.squash = 0.6;
						if (o.type === 'roller') {
							// the snowball bursts into powder
							o.gone = true;
							this.burst(o.x, o.y - 16 * o.s, '#ffffff', 18, 170);
						} else if (o.type === 'tree') {
							// the tree shakes and drops snow off its branches
							o.shakeT = 0.5;
							this.burst(o.x, o.y - 40 * o.s, '#ffffff', 14, 110);
						} else {
							// ice chips fly off the block
							o.shakeT = 0.35;
							this.burst(o.x, o.y - 10 * o.s, '#bfe8ff', 10, 140);
						}
						this.speed *= big ? 0.5 : 0.7;
						this.gap -= big ? 22 : 11;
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
		// no word is left behind the end screen
		this.texts = [];
		const meters = Math.floor(this.dist / 20);
		this.host.onOver({
			game: this.id,
			score: this.score(),
			durationMs: Math.round(this.t * 1000),
			headline: 'The avalanche caught Lofi',
			stats: [
				{ label: 'Distance', value: `${meters} m` },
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
	/** Draw an object, shaking it for a moment after Lofi crashes into it. */
	private drawObj(c: CanvasRenderingContext2D, o: Obj, t: number) {
		if (!o.shakeT || reduceMotion) return this.drawObjBody(c, o, t);
		c.save();
		c.translate(Math.sin(o.shakeT * 70) * 3.5 * Math.min(1, o.shakeT / 0.3), 0);
		this.drawObjBody(c, o, t);
		c.restore();
	}

	private drawObjBody(c: CanvasRenderingContext2D, o: Obj, t: number) {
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
		}
	}

	/** Three little stars orbiting over Lofi's head after a crash. */
	private drawDizzy(c: CanvasRenderingContext2D, x: number, y: number, t: number, alpha: number) {
		c.save();
		c.globalAlpha = alpha;
		for (let i = 0; i < 3; i++) {
			const a = (reduceMotion ? 0 : t * 6) + (i * Math.PI * 2) / 3;
			const sx = x + Math.cos(a) * 18;
			const sy = y + Math.sin(a) * 5;
			c.beginPath();
			for (let j = 0; j < 10; j++) {
				const r = j % 2 ? 2.4 : 5.5;
				const b = (j / 10) * Math.PI * 2 - Math.PI / 2;
				c.lineTo(sx + Math.cos(b) * r, sy + Math.sin(b) * r);
			}
			c.closePath();
			c.fillStyle = COLORS.gold;
			c.fill();
			c.lineWidth = 1.2;
			c.strokeStyle = COLORS.outline;
			c.stroke();
		}
		c.restore();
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
		// the same bright snow as the Snowball Stack ground
		c.fillStyle = '#e8f1fc';
		c.fillRect(-10, -10, vw + 20, vh + 20);
		const shift = mod(vw / 2 - this.camX, W);
		this.drawPatches(c, shift);
		for (let ox = shift - W; ox < vw + W; ox += W) {
			// every other bump becomes a drift; all of them reads as clutter
			for (let i = 0; i < bumps.length; i += 2) {
				const b = bumps[i];
				const y = mod(b.y - this.dist, vh + 80) - 40;
				drawDrift(c, ox + b.x, y, b.w);
			}
		}
		this.drawSlope(c, shift);

		// world layer: everything that lives on the slope
		c.save();
		c.translate(vw / 2 - this.camX, 0);
		if (this.trail.length > 1) {
			// the tracks follow Lofi's path and fade out further back up the slope
			const tg = c.createLinearGradient(0, this.py - 280, 0, this.py);
			tg.addColorStop(0, 'rgba(120,160,210,0)');
			tg.addColorStop(1, 'rgba(120,160,210,.45)');
			c.strokeStyle = tg;
			c.lineWidth = 3;
			c.lineCap = 'round';
			const spread = lofiFoot(LOFI_SCALE, {}, 1).x;
			for (const off of [-spread, spread]) {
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

		// in the menu and on the end screen, nothing stands behind the footer's words
		const end = this.state === 'idle' || this.state === 'over' ? vh - this.foot - 18 : Infinity;
		const sorted = this.objs.filter((o) => o.y < end).sort((a, b) => a.y - b.y);
		// the jump pad and speed boost lie on the snow, so they always go under Lofi; everything else
		// draws behind him while it is higher up the slope and in front once it is lower down
		const underfoot = (o: Obj) => o.type === 'ramp' || o.type === 'ice';
		for (const o of sorted) if (underfoot(o) || o.y <= this.py) this.drawObj(c, o, t);

		for (const p of this.parts) {
			const k = p.life / p.max;
			if (p.color !== '#ffffff') {
				c.globalAlpha = k;
				c.fillStyle = p.color;
				ell(c, p.x, p.y, p.r, p.r);
				continue;
			}
			// white powder is a soft wisp of mist: stretched along its path, no outline, spreading
			// out and fading as it settles
			const spread = 1 + (1 - k) * 1.6;
			c.save();
			c.globalAlpha = k * 0.8;
			c.translate(p.x, p.y);
			c.rotate(Math.atan2(p.vy - this.speed * 0.2, p.vx));
			c.scale(p.r * 3 * spread, p.r * 1.3 * spread);
			const mist = c.createRadialGradient(0, 0, 0, 0, 0, 1);
			mist.addColorStop(0, 'rgba(255,255,255,.95)');
			mist.addColorStop(1, 'rgba(255,255,255,0)');
			c.fillStyle = mist;
			c.beginPath();
			c.arc(0, 0, 1, 0, Math.PI * 2);
			c.fill();
			c.restore();
		}
		c.globalAlpha = 1;

		// Lofi on green skis
		// longer jumps also fly higher
		const lift = this.air > 0 ? Math.sin((1 - this.air / this.airMax) * Math.PI) * 46 * Math.sqrt(this.airMax / AIR_TIME) : 0;
		const blink = this.inv > 0 && Math.floor(t * 14) % 2 === 1;
		c.fillStyle = 'rgba(20,45,90,.22)';
		ell(c, this.px, this.py + 2, 24 - lift * 0.2, 7 - lift * 0.05);
		// straight riding: arms low with the poles; air: arms up; after a crash Lofi stumbles: he wobbles,
		// flails his arms, sinks at the knees and his skis scissor, fading out as he recovers
		const stum = this.stumble / STUMBLE;
		const wob = reduceMotion ? 0 : Math.sin(t * 5) * stum;
		const flail = stum > 0.25 ? 0.35 + (reduceMotion ? 0 : Math.sin(t * 7) * 0.3) : 0;
		const lofiPose = {
			t,
			lean: this.lean + wob * 0.3,
			arms: this.air > 0 ? 0.8 : flail || (this.boost > 0 ? 0.02 : 0.12),
			bob: this.state === 'play',
			ski: true,
			crouch: Math.max(this.crouch, 0.6 * stum),
			reach: this.air > 0 ? 0 : stum > 0 ? (reduceMotion ? 0 : Math.sin(t * 5)) * stum : this.reach,
			// eased with the lean, so the legs swing round smoothly
			turn: this.air > 0 ? 0 : clamp(this.lean / 0.35 + wob, -1, 1),
			// Lofi looks the way he is steering
			flip: this.vx < -60,
			squash: this.squash,
			shadow: false,
			alpha: blink ? 0.45 : 1,
		};
		const feetY = this.py - lift;
		// the skis point the way Lofi is travelling (down the slope plus the sideways carve), eased so a
		// hard turn still reads; in the air they wobble a little
		const heading =
			clamp(-Math.atan2(this.vx, Math.max(60, this.speed)) * 0.7, -0.6, 0.6) +
			(this.air > 0 && !reduceMotion ? Math.sin(t * 10) * 0.15 : 0);
		const feet = [-1, 1].map((side) => {
			const f = lofiFoot(LOFI_SCALE, lofiPose, side);
			return { x: this.px + f.x, y: feetY + f.y };
		});
		c.save();
		c.globalAlpha = blink ? 0.45 : 1;
		drawSkis(c, feet, heading + wob * 0.2, this.air > 0, wob * 0.25);
		c.restore();
		drawLofiArt(c, this.px, feetY, LOFI_SCALE, lofiPose);
		c.save();
		c.globalAlpha = blink ? 0.45 : 1;
		drawPoles(c, this.px, feetY, 1, LOFI_SCALE, lofiPose, this.air > 0 ? 1 : 0);
		c.restore();
		// dizzy stars circle Lofi's head while he stumbles
		if (stum > 0) this.drawDizzy(c, this.px, feetY - 78, t, Math.min(1, stum * 2));
		// the active shield rides above Lofi's head
		if (this.shield) {
			const headY = this.py - 92 - lift + (reduceMotion ? 0 : Math.sin(t * 3) * 1.5);
			this.drawShieldIcon(c, this.px, headY, 0.85);
		}

		for (const o of sorted) if (!underfoot(o) && o.y > this.py) this.drawObj(c, o, t);
		c.restore();

		// the avalanche spans the whole window
		// a full meter keeps the avalanche at the top edge; an empty one has it right on Lofi's heels,
		// and when Lofi is caught it keeps rolling down until it covers the whole screen
		const k = Math.max(0, vh - LOOK_SAFE - 110) / GAP_MAX;
		const front = this.py - 80 - (this.gap > 0 ? this.gap * k : this.gap);
		this.drawAvalanche(c, front, vw, t);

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

	/**
	 * The avalanche: a wall of snow, light blue at the back and white at the front, ending in one
	 * smooth wavy edge with a thin outline, a pale blue rim and a soft shadow on the slope below.
	 */
	private drawAvalanche(c: CanvasRenderingContext2D, front: number, vw: number, t: number) {
		const tt = reduceMotion ? 0 : t;
		// the wave rolls slowly sideways and gently rises and falls
		const edge = (x: number) => front + Math.sin(x / 70 + tt * 1.1) * 7 + Math.sin(x / 29 - tt * 0.7) * 2.5;
		// join = true continues the current path instead of starting a new one
		const trace = (dy: number, join = false) => {
			if (join) c.lineTo(-10, edge(-10) + dy);
			else c.moveTo(-10, edge(-10) + dy);
			for (let x = -10; x <= vw + 10; x += 8) c.lineTo(x, edge(x) + dy);
		};

		// soft blue shadow on the slope just below the edge
		const sh = c.createLinearGradient(0, front, 0, front + 40);
		sh.addColorStop(0, 'rgba(110,140,210,.28)');
		sh.addColorStop(1, 'rgba(110,140,210,0)');
		c.fillStyle = sh;
		c.beginPath();
		trace(0);
		c.lineTo(vw + 10, front + 40);
		c.lineTo(-10, front + 40);
		c.closePath();
		c.fill();

		// the wall itself
		const ag = c.createLinearGradient(0, 0, 0, Math.max(1, front));
		ag.addColorStop(0, '#c4d4ee');
		ag.addColorStop(1, '#f7faff');
		c.fillStyle = ag;
		c.beginPath();
		c.moveTo(-10, -10);
		trace(0, true);
		c.lineTo(vw + 10, -10);
		c.closePath();
		c.fill();

		// a pale blue rim just inside the edge
		c.lineJoin = 'round';
		c.lineWidth = 9;
		c.strokeStyle = 'rgba(170,195,240,.55)';
		c.beginPath();
		trace(-6);
		c.stroke();

		// the thin outline along the front
		c.lineWidth = 2;
		c.strokeStyle = '#6f88b4';
		c.beginPath();
		trace(0);
		c.stroke();
	}

	/** Soft snow patches sliding up the slope, like the Snowball Stack ground but fainter. */
	private drawPatches(c: CanvasRenderingContext2D, shift: number) {
		c.fillStyle = 'rgba(140,160,195,.08)';
		for (let ox = shift - W; ox < this.vw + W; ox += W) {
			for (const p of PATCHES) {
				const x = ox + p.x;
				const y = mod(p.y - this.dist, this.vh + 300) - 150;
				c.beginPath();
				c.ellipse(x, y, p.size * 1.4, p.size * 0.45, 0, 0, Math.PI * 2);
				c.ellipse(x + p.size * 0.7, y - p.size * 0.15, p.size * 0.8, p.size * 0.35, 0, 0, Math.PI * 2);
				c.fill();
			}
		}
	}

	/** Snow grain and downhill streaks that stretch with speed. */
	private drawSlope(c: CanvasRenderingContext2D, shift: number) {
		const grain = this.slopeGrain(c);
		if (grain) {
			grain.setTransform(new DOMMatrix().translateSelf(shift, -mod(this.dist, 120)));
			c.fillStyle = grain;
			c.fillRect(-10, -10, this.vw + 20, this.vh + 20);
		}
		const fast = clamp((this.speed - 240) / 300, 0, 1);
		// short, faint streaks that fade out at both ends and stretch only a little with speed
		const peak = (0.05 + fast * 0.05).toFixed(3);
		c.lineWidth = 1.2;
		c.lineCap = 'round';
		for (let ox = shift - W; ox < this.vw + W; ox += W) {
			for (const s of STREAKS) {
				const x = ox + s.x;
				if (x < -10 || x > this.vw + 10) continue;
				const y = mod(s.y - this.dist, this.vh + 200) - 100;
				const len = s.len * (12 + fast * 14);
				const g = c.createLinearGradient(0, y, 0, y + len);
				g.addColorStop(0, 'rgba(140,170,215,0)');
				g.addColorStop(0.5, `rgba(140,170,215,${peak})`);
				g.addColorStop(1, 'rgba(140,170,215,0)');
				c.strokeStyle = g;
				c.beginPath();
				c.moveTo(x, y);
				c.lineTo(x, y + len);
				c.stroke();
			}
		}
	}

	/** A tile of tiny light and dark specks, made once and repeated over the slope. */
	private slopeGrain(c: CanvasRenderingContext2D) {
		if (this.grain && this.grainFor === c) return this.grain;
		const tile = document.createElement('canvas');
		tile.width = tile.height = 120;
		const g = tile.getContext('2d');
		if (!g) return null;
		// the Snowball Stack ground's light and dark grain, but sparser and fainter so the slope stays calm
		for (let i = 0; i < 900; i++) {
			const light = Math.random() < 0.55;
			g.fillStyle = light ? `rgba(236,244,255,${rand(0.05, 0.13).toFixed(3)})` : `rgba(120,130,148,${rand(0.045, 0.1).toFixed(3)})`;
			const s = Math.random() < 0.85 ? 1 : 2;
			g.fillRect(Math.floor(rand(0, 120)), Math.floor(rand(0, 120)), s, s);
		}
		this.grain = c.createPattern(tile, 'repeat');
		this.grainFor = c;
		return this.grain;
	}

	/** Compact HUD pinned to the top centre of the window. */
	private drawHud(c: CanvasRenderingContext2D, t: number) {
		// the same style as the other games: a big score at the top, with the avalanche gap bar under it
		const cx = this.vw / 2;
		const bw = 110;
		if (showsScore(this.state)) label(c, String(this.score()), cx, 40, 38, COLORS.score);
		// the bar and the shield only show during a run, not on the menu
		if (this.state !== 'play' && this.state !== 'ending') return;
		const pct = clamp(this.gap / GAP_MAX, 0, 1);
		c.fillStyle = 'rgba(12,26,51,.55)';
		rrect(c, cx - bw / 2, 66, bw, 8, 4);
		c.fill();
		c.fillStyle = pct > 0.5 ? '#7fe0b0' : pct > 0.25 ? COLORS.gold : COLORS.ember;
		if (pct > 0) {
			rrect(c, cx - bw / 2, 66, Math.max(8, bw * pct), 8, 4);
			c.fill();
		}
		// the active power up, just under the bar
		if (this.shield) label(c, 'SHIELD', cx, 94, 13, COLORS.lofi);
	}
}
