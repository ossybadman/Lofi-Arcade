import { COLORS, clamp, drawLofi, drawTexts, ell, label, rand, reduceMotion, updateTexts, type FloatText } from './draw';
import { H, W, type Game, type GameHost, type GameState } from './types';

interface Spike {
	type: 'spike';
	x: number;
	fromTop: boolean;
	len: number;
	w: number;
}
interface Flake {
	type: 'flake';
	x: number;
	y: number;
	got: boolean;
}
type Item = Spike | Flake;

interface Puff {
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	col: string;
}

const LX = 105;
const SEG = 20;
const R = 12;

/** Stars as fractions of the view, so they fill any window size. */
const stars = Array.from({ length: 80 }, () => ({ x: rand(0, 1), y: rand(0, 1), r: rand(0.5, 1.5), tw: rand(0, 6) }));

export class BlizzardGlide implements Game {
	readonly id = 'glide' as const;
	state: GameState = 'idle';

	private vw = W;
	private vh = H;

	private t = 0;
	private dist = 0;
	private speed = 170;
	private y = H / 2;
	private vy = 0;
	private holding = false;
	private flakes = 0;
	private texts: FloatText[] = [];
	private puffs: Puff[] = [];
	private trail: { x: number; y: number; life: number }[] = [];
	private crash = 0;
	private top: number[] = [];
	private bot: number[] = [];
	private items: Item[] = [];
	private genX = 0;
	private center = H / 2;
	private cv = 0;
	private nextObs = 560;

	constructor(private host: GameHost) {
		this.reset();
	}

	resize(w: number, h: number) {
		this.vw = w;
		this.vh = h;
	}

	/** The cave is H tall in world space; centre it vertically in the window. */
	private get oy() {
		return (this.vh - H) / 2;
	}

	reset() {
		this.t = 0;
		this.dist = 0;
		this.speed = 170;
		this.y = H / 2;
		this.vy = 0;
		this.holding = false;
		this.flakes = 0;
		this.texts = [];
		this.puffs = [];
		this.trail = [];
		this.crash = 0;
		this.top = [];
		this.bot = [];
		this.items = [];
		this.genX = 0;
		this.center = H / 2;
		this.cv = 0;
		this.nextObs = 560;
		this.travelled = 0;
		while (this.genX < this.vw + 400) this.gen();
	}

	start() {
		this.reset();
		this.state = 'play';
	}

	private gap() {
		return Math.max(150, 300 - Math.max(0, this.genX - 500) / 45);
	}

	/** Extend the cave by one segment. The first 600px are a calm, straight tunnel. */
	private gen() {
		const calm = this.genX < 600;
		this.cv += calm ? 0 : rand(-12, 12);
		this.cv = clamp(this.cv, -18, 18);
		this.center = clamp(this.center + this.cv * 0.6, 160, H - 160);
		if (this.center <= 160 || this.center >= H - 160) this.cv *= -0.5;
		const gap = this.gap();
		this.top.push(this.center - gap / 2);
		this.bot.push(this.center + gap / 2);
		const x = this.genX;
		if (x > this.nextObs) {
			this.items.push({ type: 'spike', x, fromTop: Math.random() < 0.5, len: rand(0.25, 0.45) * gap, w: 26 });
			this.nextObs = x + rand(220, 340) * Math.max(0.7, 1 - x / 12000);
		} else if (x > 300 && Math.random() < 0.07) {
			this.items.push({ type: 'flake', x, y: this.center + rand(-gap * 0.25, gap * 0.25), got: false });
		}
		this.genX += SEG;
	}

	private wallAt(wx: number) {
		const i = wx / SEG;
		const i0 = Math.max(0, Math.floor(i));
		const f = i - i0;
		const a = this.top[i0] ?? this.top[this.top.length - 1];
		const b = this.top[i0 + 1] ?? a;
		const a2 = this.bot[i0] ?? this.bot[this.bot.length - 1];
		const b2 = this.bot[i0 + 1] ?? a2;
		return { top: a + (b - a) * f, bot: a2 + (b2 - a2) * f };
	}

	private text(txt: string, x: number, y: number, col: string, size = 18) {
		this.texts.push({ txt, x, y, col, size, life: 1 });
	}

	private crashNow() {
		if (this.crash) return;
		this.crash = 1.1;
		this.state = 'ending';
		this.holding = false;
		this.host.sfx.hit();
		const n = reduceMotion ? 8 : 26;
		for (let i = 0; i < n; i++) {
			this.puffs.push({ x: LX, y: this.y, vx: rand(-160, 120), vy: rand(-200, 120), life: 0.8, col: i % 2 ? '#ffffff' : COLORS.lofi });
		}
	}

	private hitsSpike(s: Spike) {
		const sx = s.x - this.dist;
		if (Math.abs(sx - LX) > s.w / 2 + R) return false;
		const w = this.wallAt(s.x);
		// The probe is the point of Lofi closest to the spike's wall.
		const probeY = s.fromTop ? this.y - R : this.y + R;
		const along = s.fromTop ? (probeY - w.top) / s.len : (w.bot - probeY) / s.len;
		if (along < 0 || along > 1) return false;
		const half = (1 - along) * (s.w / 2);
		return Math.abs(sx - LX) < half + R * 0.6;
	}

	update(dt: number) {
		if (this.state !== 'play' && this.state !== 'ending') return;
		this.t += dt;
		if (this.crash) {
			this.crash -= dt;
			this.vy += 900 * dt;
			this.y += this.vy * dt;
			for (const p of this.puffs) {
				p.vy += 500 * dt;
				p.x += p.vx * dt;
				p.y += p.vy * dt;
				p.life -= dt;
			}
			if (this.crash <= 0) {
				this.crash = 0;
				this.finish();
			}
			return;
		}
		this.speed = Math.min(330, 170 + this.t * 3.2);
		const ease = Math.min(1, 0.35 + this.t / 1.5);
		this.vy += (this.holding ? -900 : 560 * ease) * dt;
		this.vy = clamp(this.vy, -300, 320);
		this.y += this.vy * dt;
		this.dist += this.speed * dt;
		while (this.genX < this.dist + this.vw + 400) this.gen();

		const w = this.wallAt(this.dist + LX);
		if (this.y - R < w.top || this.y + R > w.bot) {
			this.crashNow();
			return;
		}
		for (const it of this.items) {
			if (it.type === 'flake') {
				const sx = it.x - this.dist;
				if (!it.got && Math.hypot(sx - LX, it.y - this.y) < 22) {
					it.got = true;
					this.flakes++;
					this.text('+10', sx, it.y - 18, COLORS.gold, 15);
					this.host.sfx.flake();
				}
			} else if (this.hitsSpike(it)) {
				this.crashNow();
				return;
			}
		}
		this.items = this.items.filter((it) => it.x - this.dist > -60);
		if (this.top.length > 400) {
			// keep memory flat on long runs: drop segments far behind and shift indexes
			const drop = Math.floor(this.dist / SEG) - 20;
			if (drop > 0) {
				this.top.splice(0, drop);
				this.bot.splice(0, drop);
				const shift = drop * SEG;
				this.dist -= shift;
				this.genX -= shift;
				this.nextObs -= shift;
				this.travelled += shift;
				for (const it of this.items) it.x -= shift;
			}
		}
		if (!reduceMotion) this.trail.push({ x: LX - 22, y: this.y + 4, life: 0.5 });
		for (const p of this.trail) {
			p.x -= this.speed * dt;
			p.life -= dt;
		}
		this.trail = this.trail.filter((p) => p.life > 0);
		this.texts = updateTexts(this.texts, dt);
		for (const tx of this.texts) tx.x -= this.speed * dt * 0.5;
	}

	/** Distance dropped from the arrays on long runs; added back for scoring. */
	private travelled = 0;

	private metres() {
		return Math.floor((this.dist + this.travelled) / 10);
	}

	private finish() {
		this.state = 'over';
		this.host.onOver({
			game: this.id,
			score: this.metres() + this.flakes * 10,
			durationMs: Math.round(this.t * 1000),
			headline: 'Lofi hit the ice',
			stats: [
				{ label: 'Distance', value: `${this.metres()} m` },
				{ label: 'Flakes', value: String(this.flakes) },
				{ label: 'Time', value: `${this.t.toFixed(1)} s` },
			],
		});
	}

	// ---------- input ----------
	pointerDown() {
		this.holding = true;
	}
	pointerMove() {}
	pointerUp() {
		this.holding = false;
	}
	keyDown(key: string) {
		if (key === ' ' || key === 'Enter' || key === 'ArrowUp' || key === 'w' || key === 'this.vw') {
			this.holding = true;
			return true;
		}
		return false;
	}
	keyUp(key: string) {
		if (key === ' ' || key === 'Enter' || key === 'ArrowUp' || key === 'w' || key === 'this.vw') this.holding = false;
	}
	releaseInput() {
		this.holding = false;
	}

	// ---------- drawing ----------
	draw(c: CanvasRenderingContext2D, t: number) {
		const g = c.createLinearGradient(0, 0, 0, this.vh);
		g.addColorStop(0, '#0b1a36');
		g.addColorStop(1, '#1b3a68');
		c.fillStyle = g;
		c.fillRect(0, 0, this.vw, this.vh);
		const scroll = this.dist + this.travelled;
		for (const s of stars) {
			const x = (((s.x - (scroll * 0.1) / this.vw) % 1) + 1) % 1;
			c.globalAlpha = 0.3 + 0.4 * Math.sin(t * 2 + s.tw);
			c.fillStyle = '#ffffff';
			ell(c, x * this.vw, s.y * this.vh, s.r, s.r);
		}
		c.globalAlpha = 1;

		const oy = this.oy;
		c.save();
		c.translate(0, oy);

		const i0 = Math.max(0, Math.floor(this.dist / SEG) - 1);
		const i1 = Math.min(this.top.length - 1, i0 + Math.ceil(this.vw / SEG) + 3);
		for (const [arr, isTop] of [
			[this.top, true],
			[this.bot, false],
		] as const) {
			c.beginPath();
			c.moveTo(i0 * SEG - this.dist, isTop ? -oy - 10 : H + oy + 10);
			for (let i = i0; i <= i1; i++) c.lineTo(i * SEG - this.dist, arr[i]);
			c.lineTo(i1 * SEG - this.dist, isTop ? -oy - 10 : H + oy + 10);
			c.closePath();
			c.fillStyle = '#2d4f82';
			c.fill();
			c.beginPath();
			for (let i = i0; i <= i1; i++) {
				const x = i * SEG - this.dist;
				if (i === i0) c.moveTo(x, arr[i]);
				else c.lineTo(x, arr[i]);
			}
			c.strokeStyle = COLORS.ice;
			c.lineWidth = 5;
			c.stroke();
			c.strokeStyle = COLORS.outline;
			c.lineWidth = 1.5;
			c.stroke();
		}

		for (const it of this.items) {
			const sx = it.x - this.dist;
			if (sx < -40 || sx > this.vw + 40) continue;
			if (it.type === 'spike') {
				const w = this.wallAt(it.x);
				const base = it.fromTop ? w.top - 4 : w.bot + 4;
				const tip = it.fromTop ? w.top + it.len : w.bot - it.len;
				c.fillStyle = '#bfe3fb';
				c.strokeStyle = COLORS.outline;
				c.lineWidth = 2;
				c.beginPath();
				c.moveTo(sx - it.w / 2, base);
				c.lineTo(sx + it.w / 2, base);
				c.lineTo(sx, tip);
				c.closePath();
				c.fill();
				c.stroke();
				c.strokeStyle = 'rgba(255,255,255,.9)';
				c.beginPath();
				c.moveTo(sx - 4, base);
				c.lineTo(sx - 1, (base + tip) / 2);
				c.stroke();
			} else if (!it.got) {
				c.save();
				c.translate(sx, it.y);
				c.rotate(t * 2);
				c.lineCap = 'round';
				c.fillStyle = 'rgba(255,207,92,.25)';
				ell(c, 0, 0, 15, 15);
				for (const [col, lw] of [
					['#9a6a0c', 5],
					[COLORS.gold, 3],
				] as const) {
					c.strokeStyle = col;
					c.lineWidth = lw;
					c.beginPath();
					for (let i = 0; i < 3; i++) {
						const a = (i * Math.PI) / 3;
						c.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
						c.lineTo(-Math.cos(a) * 10, -Math.sin(a) * 10);
					}
					c.stroke();
				}
				c.restore();
			}
		}

		for (const p of this.trail) {
			c.globalAlpha = p.life * 1.4;
			c.fillStyle = '#ffffff';
			ell(c, p.x, p.y, 2.5, 2.5);
		}
		c.globalAlpha = 1;

		if (!this.crash || this.crash > 0.9) {
			const tilt = clamp(this.vy / 600, -0.45, 0.45);
			c.save();
			c.translate(LX, this.y);
			c.rotate(tilt);
			c.strokeStyle = '#6b4a2b';
			c.lineWidth = 1.5;
			c.beginPath();
			c.moveTo(-10, -26);
			c.lineTo(0, -48);
			c.moveTo(10, -26);
			c.lineTo(0, -48);
			c.stroke();
			c.fillStyle = COLORS.ember;
			c.strokeStyle = COLORS.outline;
			c.lineWidth = 2;
			c.beginPath();
			c.moveTo(-34, -52);
			c.quadraticCurveTo(0, -78, 34, -52);
			c.quadraticCurveTo(0, -60, -34, -52);
			c.closePath();
			c.fill();
			c.stroke();
			c.restore();
			drawLofi(c, LX, this.y + 18, 0.42, { t, lean: tilt, arms: 0.95, shadow: false });
		}
		for (const p of this.puffs) {
			c.globalAlpha = clamp(p.life / 0.4, 0, 1);
			c.fillStyle = p.col;
			ell(c, p.x, p.y, 3, 3);
		}
		c.globalAlpha = 1;
		drawTexts(c, this.texts);
		c.restore();
		label(c, String(this.metres() + this.flakes * 10), this.vw / 2, 40, 38, COLORS.snow);
		label(c, `${this.metres()} m`, this.vw / 2, 70, 13, COLORS.ice);
	}
}
