import {
	COLORS,
	FONT,
	Snowfall,
	clamp,
	drawLofi,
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

const PY = 360;
const GAP_MAX = 170;
const POINTS_FLAKE = 25;
const POINTS_JUMP = 50;
const AIR_TIME = 0.8;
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
	private squash = 0;
	private dying = 0;
	private lean = 0;
	private lastRamp = -999;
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
		this.lean = 0;
		this.lastRamp = -999;
		for (let i = 0; i < 4; i++) this.add('flake', 0, 450 + i * 36);
		this.add('tree', -110, 520, 1.1);
		this.add('tree', 120, 600);
		this.add('rock', 70, 470);
		// scenery for the rest of a wide or tall view, clear of the starting lane
		const half = this.vw / 2 + 40;
		const n = Math.round((((this.vw + 80) * (this.vh + 60)) / (BASE_SPAN * 600)) * 4);
		for (let i = 0; i < n; i++) {
			const x = rand(-half, half);
			const y = rand(420, this.vh + 60);
			if (Math.abs(x) < 150 && y < 640) continue;
			if (Math.random() < 0.7) this.add('tree', x, y, rand(0.9, 1.25));
			else this.add('rock', x, y, rand(0.8, 1.2));
		}
	}

	start() {
		this.reset();
		this.state = 'play';
	}

	private add(type: ObjType, x: number, y: number, s = 1, vx = 0) {
		this.objs.push({ type, x, y, s, vx, rot: rand(0, 6) });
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
		const half = this.vw / 2 + 40;
		const x = this.camX + rand(-half, half);
		const y = this.vh + 50;
		if (pick === 'line') {
			const n = 3 + Math.floor(Math.random() * 3);
			const curve = rand(-14, 14);
			for (let i = 0; i < n; i++) this.add('flake', x + curve * i, y + i * 34);
		} else if (pick === 'tree') this.add('tree', x, y, rand(0.9, 1.25));
		else if (pick === 'rock') this.add('rock', x, y, rand(0.8, 1.2));
		else if (pick === 'roller') {
			const fromLeft = Math.random() < 0.5;
			// the original 360 wide game launched rollers just past its edges, 200px from Lofi;
			// on wider screens they start the same distance away and roll in from below
			const edge = Math.min(this.vw / 2, 200) + 20;
			this.add('roller', this.camX + (fromLeft ? -edge : edge), y, rand(0.9, 1.2), (fromLeft ? 1 : -1) * rand(60, 110));
		} else if (pick === 'ramp') {
			this.lastRamp = this.dist;
			this.add('ramp', x, y);
			for (let i = 1; i <= 3; i++) this.add('flake', x, y + 60 + i * 40);
		} else this.add(pick, x, y);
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
		const base = Math.min(600, 240 + this.t * 9);
		this.speed += (base + (this.boost > 0 ? 150 : 0) - this.speed) * Math.min(1, dt * 1.2);
		const aval = Math.min(560, 200 + this.t * 8.5);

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
				this.text('Caught!', this.px, PY - 80, COLORS.ember, 22);
				sfx.over();
			}
		}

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
				this.text(`+${POINTS_JUMP} Big air!`, this.px, PY - 90, COLORS.lofi);
				this.burst(this.px, PY, '#ffffff', 14, 140);
				sfx.land();
			}
		}

		// scroll world
		const dy = this.speed * dt;
		this.dist += dy;
		for (const o of this.objs) {
			o.y -= dy;
			if (o.type === 'roller') {
				o.x += o.vx * dt;
				o.rot += (o.vx * dt) / 18;
			}
			if (o.type === 'flake' && this.magnet > 0) {
				const dx = this.px - o.x;
				const dyy = PY - 18 - o.y;
				const d = Math.hypot(dx, dyy);
				if (d < 150 && d > 1) {
					o.x += (dx / d) * 320 * dt;
					o.y += (dyy / d) * 320 * dt;
				}
			}
		}
		for (const p of this.trail) p.y -= dy;
		this.trail.push({ x: this.px, y: PY, air: this.air > 0 });
		this.trail = this.trail.filter((p) => p.y > -20).slice(-240);
		const keep = this.vw / 2 + 120;
		this.objs = this.objs.filter((o) => o.y > -80 && !o.gone && Math.abs(o.x - this.camX) < keep);

		if (Math.abs(this.vx) > 150 && this.air <= 0 && !reduceMotion) {
			this.parts.push({
				x: this.px - Math.sign(this.vx) * 20,
				y: PY,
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
			this.nextSpawn = rand(60, 120) * Math.max(0.58, 1 - this.t / 110);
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
			const dy = o.y - PY;
			switch (o.type) {
				case 'flake':
					if (dx * dx + (dy + 18) * (dy + 18) < 26 * 26) {
						o.gone = true;
						this.flakes++;
						this.gap = Math.min(GAP_MAX, this.gap + 3);
						this.text(`+${POINTS_FLAKE}`, o.x, o.y - 24, COLORS.gold);
						sfx.flake();
					}
					break;
				case 'ice':
					if (!o.used && Math.abs(dx) < 28 && Math.abs(dy) < 14) {
						o.used = true;
						this.boost = 1.6;
						this.text('Boost!', this.px, PY - 80, COLORS.lofi);
						sfx.boost();
					}
					break;
				case 'ramp':
					if (!o.used && this.air <= 0 && Math.abs(dx) < 30 && Math.abs(dy) < 14) {
						o.used = true;
						this.air = AIR_TIME;
						sfx.jump();
					}
					break;
				case 'shield':
					if (dx * dx + (dy + 16) * (dy + 16) < 26 * 26) {
						o.gone = true;
						this.shield = true;
						this.text('Ice shield!', this.px, PY - 80, COLORS.lofi);
						sfx.shield();
					}
					break;
				case 'magnet':
					if (dx * dx + (dy + 16) * (dy + 16) < 26 * 26) {
						o.gone = true;
						this.magnet = 7;
						this.text('Flake magnet!', this.px, PY - 80, COLORS.gold);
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
							this.text('Shield saved you!', this.px, PY - 80, COLORS.lofi, 16);
							this.burst(this.px, PY - 40, COLORS.ice, 16, 160);
							sfx.shieldBreak();
							break;
						}
						const big = o.type !== 'rock';
						this.inv = 1;
						this.shake = 0.35;
						this.speed *= big ? 0.4 : 0.65;
						this.gap -= big ? 28 : 14;
						this.text(big ? 'Oof!' : 'Bonk!', this.px, PY - 80, COLORS.ember, 20);
						this.burst(this.px, PY - 20, '#ffffff', 12, 120);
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
				{ label: 'Flakes', value: String(this.flakes) },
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
			case 'tree': {
				c.save();
				c.translate(o.x, o.y);
				c.scale(o.s, o.s);
				c.fillStyle = 'rgba(40,80,130,.18)';
				ell(c, 6, 1, 18, 5);
				c.fillStyle = '#7a5236';
				c.fillRect(-3, -10, 6, 11);
				for (let i = 0; i < 3; i++) {
					const y0 = -8 - i * 13;
					const w = 18 - i * 4;
					c.fillStyle = o.hit ? '#4b8a84' : '#2c6e6a';
					c.beginPath();
					c.moveTo(-w, y0);
					c.lineTo(w, y0);
					c.lineTo(0, y0 - 22);
					c.closePath();
					c.fill();
					c.strokeStyle = COLORS.outline;
					c.lineWidth = 1.5;
					c.stroke();
					c.fillStyle = '#ffffff';
					c.beginPath();
					c.moveTo(-w * 0.45, y0 - 12);
					c.lineTo(w * 0.45, y0 - 12);
					c.lineTo(0, y0 - 22);
					c.closePath();
					c.fill();
				}
				c.restore();
				break;
			}
			case 'rock':
				c.save();
				c.translate(o.x, o.y);
				c.scale(o.s, o.s);
				c.fillStyle = 'rgba(40,80,130,.18)';
				ell(c, 3, 2, 16, 5);
				c.fillStyle = '#7f8ba0';
				ell(c, 0, -6, 15, 10);
				c.strokeStyle = COLORS.outline;
				c.lineWidth = 1.5;
				c.beginPath();
				c.ellipse(0, -6, 15, 10, 0, 0, Math.PI * 2);
				c.stroke();
				c.fillStyle = '#a6b1c3';
				ell(c, -4, -9, 7, 4);
				c.fillStyle = '#ffffff';
				ell(c, 2, -14, 8, 3);
				c.restore();
				break;
			case 'roller': {
				const r = 17 * o.s;
				c.fillStyle = 'rgba(40,80,130,.18)';
				ell(c, o.x, o.y + 2, r, 5);
				c.strokeStyle = 'rgba(150,180,220,.6)';
				c.lineWidth = 2;
				for (let i = 0; i < 3; i++) {
					const lx = o.x - Math.sign(o.vx) * (r + 6 + i * 7);
					c.beginPath();
					c.moveTo(lx, o.y - r + 4 + i * 9);
					c.lineTo(lx - Math.sign(o.vx) * 10, o.y - r + 4 + i * 9);
					c.stroke();
				}
				const g = c.createRadialGradient(o.x - r * 0.35, o.y - r - r * 0.4, r * 0.1, o.x, o.y - r, r);
				g.addColorStop(0, '#ffffff');
				g.addColorStop(1, '#b9cce6');
				c.fillStyle = g;
				c.beginPath();
				c.arc(o.x, o.y - r, r, 0, Math.PI * 2);
				c.fill();
				c.strokeStyle = COLORS.outline;
				c.lineWidth = 1.5;
				c.stroke();
				c.fillStyle = 'rgba(120,150,195,.45)';
				for (let i = 0; i < 3; i++) {
					const a = o.rot + i * 2.1;
					ell(c, o.x + Math.cos(a) * r * 0.55, o.y - r + Math.sin(a) * r * 0.55, 3, 2, a);
				}
				break;
			}
			case 'flake': {
				const r = 11;
				c.save();
				c.translate(o.x, o.y - 18);
				c.rotate(t * 2 + o.rot);
				c.fillStyle = 'rgba(255,207,92,.25)';
				ell(c, 0, 0, 16, 16);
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
						c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
						c.lineTo(-Math.cos(a) * r, -Math.sin(a) * r);
					}
					c.stroke();
				}
				c.restore();
				break;
			}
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
				c.save();
				c.translate(o.x, o.y);
				c.fillStyle = 'rgba(40,80,130,.2)';
				ell(c, 0, 4, 34, 6);
				c.fillStyle = '#e9f2ff';
				c.beginPath();
				c.moveTo(-32, 6);
				c.lineTo(32, 6);
				c.lineTo(24, -14);
				c.lineTo(-24, -14);
				c.closePath();
				c.fill();
				c.strokeStyle = COLORS.outline;
				c.lineWidth = 2;
				c.stroke();
				c.fillStyle = COLORS.ember;
				for (let i = -2; i <= 2; i++) c.fillRect(i * 11 - 3, -12, 6, 16);
				label(c, 'JUMP', 0, -24, 11, '#ffffff');
				c.restore();
				break;
			case 'shield': {
				const y = o.y - 16 + Math.sin(t * 4 + o.rot) * 3;
				c.fillStyle = 'rgba(98,182,255,.25)';
				ell(c, o.x, y, 20, 20);
				c.beginPath();
				for (let i = 0; i < 6; i++) {
					const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
					const px = o.x + Math.cos(a) * 13;
					const py = y + Math.sin(a) * 13;
					if (i === 0) c.moveTo(px, py);
					else c.lineTo(px, py);
				}
				c.closePath();
				c.fillStyle = COLORS.lofi;
				c.fill();
				c.strokeStyle = COLORS.outline;
				c.lineWidth = 2;
				c.stroke();
				c.fillStyle = '#ffffff';
				ell(c, o.x - 3, y - 4, 4, 3);
				break;
			}
			case 'magnet': {
				const y = o.y - 16 + Math.sin(t * 4 + o.rot) * 3;
				c.fillStyle = 'rgba(255,207,92,.25)';
				ell(c, o.x, y, 20, 20);
				c.lineCap = 'butt';
				c.strokeStyle = COLORS.outline;
				c.lineWidth = 10;
				c.beginPath();
				c.arc(o.x, y - 2, 9, Math.PI, 0, false);
				c.lineTo(o.x + 9, y + 8);
				c.moveTo(o.x - 9, y - 2);
				c.lineTo(o.x - 9, y + 8);
				c.stroke();
				c.strokeStyle = COLORS.ember;
				c.lineWidth = 7;
				c.stroke();
				c.fillStyle = '#e8eef7';
				c.fillRect(o.x - 12.5, y + 4, 7, 6);
				c.fillRect(o.x + 5.5, y + 4, 7, 6);
				break;
			}
		}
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
		c.fillStyle = 'rgba(130,165,210,.16)';
		const shift = mod(vw / 2 - this.camX, W);
		for (let ox = shift - W; ox < vw + W; ox += W) {
			for (const b of bumps) {
				const y = mod(b.y - this.dist, vh + 80) - 40;
				ell(c, ox + b.x, y, b.w, 4);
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
		for (const o of sorted) if (o.y <= PY) this.drawObj(c, o, t);

		for (const p of this.parts) {
			c.globalAlpha = p.life / p.max;
			c.fillStyle = p.color;
			ell(c, p.x, p.y, p.r, p.r);
		}
		c.globalAlpha = 1;

		// Lofi on a snowboard
		const lift = this.air > 0 ? Math.sin((1 - this.air / AIR_TIME) * Math.PI) * 46 : 0;
		const blink = this.inv > 0 && Math.floor(t * 14) % 2 === 1;
		c.fillStyle = 'rgba(20,45,90,.22)';
		ell(c, this.px, PY + 2, 30 - lift * 0.2, 7 - lift * 0.05);
		c.save();
		c.globalAlpha = blink ? 0.45 : 1;
		c.translate(this.px, PY - lift);
		c.rotate(this.lean + (this.air > 0 ? Math.sin(t * 10) * 0.15 : 0));
		c.fillStyle = '#c4552c';
		rrect(c, -28, -3, 56, 9, 4.5);
		c.fill();
		c.fillStyle = COLORS.ember;
		rrect(c, -28, -5, 56, 8, 4);
		c.fill();
		c.strokeStyle = COLORS.outline;
		c.lineWidth = 1.5;
		rrect(c, -28, -5, 56, 10, 4.5);
		c.stroke();
		c.restore();
		drawLofi(c, this.px, PY - 3 - lift, 0.62, {
			t,
			lean: this.lean,
			arms: this.air > 0 ? 0.8 : this.inv > 0.5 ? 0.4 : 0.1,
			bob: this.state === 'play',
			flip: this.vx < -60,
			squash: this.squash,
			shadow: false,
			alpha: blink ? 0.45 : 1,
		});
		if (this.shield) {
			c.strokeStyle = `rgba(98,182,255,${0.55 + 0.25 * Math.sin(t * 6)})`;
			c.lineWidth = 3;
			c.beginPath();
			c.arc(this.px, PY - 36 - lift, 42, 0, Math.PI * 2);
			c.stroke();
		}

		for (const o of sorted) if (o.y > PY) this.drawObj(c, o, t);
		c.restore();
		this.snow.draw(c, t, dt, this.state === 'play' ? -this.speed * 0.45 : 0, 'rgba(160,190,230,.7)', vw, vh);

		// the avalanche spans the whole window
		const front = PY - 80 - this.gap;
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

		this.drawHud(c);
	}

	/** Compact HUD pinned to the top centre of the window. */
	private drawHud(c: CanvasRenderingContext2D) {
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
		label(c, `✻ ${this.flakes}`, cx + w / 2 - 14, top + 20, 17, COLORS.gold, 'right', null);
		// active power ups, just under the HUD
		const ups: [string, string][] = [];
		if (this.magnet > 0) ups.push([`MAGNET ${Math.ceil(this.magnet)}`, COLORS.gold]);
		if (this.shield) ups.push(['SHIELD', COLORS.lofi]);
		ups.forEach(([txt, col], i) => label(c, txt, cx + (i - (ups.length - 1) / 2) * 100, top + 58, 13, col));
	}
}
