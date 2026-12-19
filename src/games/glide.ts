import { COLORS, clamp, drawTexts, ell, label, rand, reduceMotion, updateTexts, type FloatText } from './draw';
import { drawLofiArt, lofiHand } from './lofi-art';
import { H, W, type Game, type GameHost, type GameState } from './types';

interface Spike {
	type: 'spike';
	x: number;
	fromTop: boolean;
	len: number;
	w: number;
}
type Item = Spike;

/** A piece of the crash burst: a clear ice shard, a water drop, or the one spray ring that stays put. */
interface Puff {
	kind: 'shard' | 'drop' | 'ring';
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	rot: number;
	spin: number;
	size: number;
}

const LX = 105;
const SEG = 20;
const R = 12;

/** Stars as fractions of the view, so they fill any window size. */
const stars = Array.from({ length: 80 }, () => ({ x: rand(0, 1), y: rand(0, 1), r: rand(0.5, 1.5), tw: rand(0, 6) }));

/** Wall colours: soft steel blue at the edge, darker deeper into the packed snow. */
// glacier ice walls: teal blue at the cave, deep blue further in
const GLASS_NEAR = '#5ca0c4';
const GLASS_DEEP = '#1e4270';
/** Spacing of the diagonal light streaks across the glass, in world pixels. */
const SHEEN_EVERY = 560;

/** Stable pseudo random 0 to 1 per streak, so each one keeps its place as it scrolls by. */
function hash(n: number) {
	const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
	return s - Math.floor(s);
}

export class BlizzardGlide implements Game {
	readonly id = 'glide' as const;
	state: GameState = 'idle';

	private vw = W;
	private vh = H;

	private t = 0;
	private dist = 0;
	private speed = 170;
	/** Lofi's x on screen: starts at the left, flies to the centre, then the cave starts scrolling. */
	private lx = LX;
	private y = H / 2;
	private vy = 0;
	private holding = false;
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
		// the menu world depends on the screen width (see lead), so rebuild it while it is only on show
		if (this.state === 'idle') this.reset();
	}

	/** How far Lofi flies from the left start to the centre. */
	private get toCentre() {
		return Math.max(0, this.vw / 2 - LX);
	}

	/** Seconds the opening takes: Lofi eases to the centre while the cave scroll eases up to full speed. */
	private get introTime() {
		return clamp(this.toCentre / 115, 0.4, 4);
	}

	/** How much further on Lofi is when the opening ends, so the calm start and first icicle stay as far ahead as before. */
	private get lead() {
		// the scroll speeds up as u * (2 - u), so it covers two thirds of full speed times the opening
		return this.toCentre + (170 * this.introTime * 2) / 3;
	}

	/** The cave is H tall in world space; centre it vertically in the window. */
	private get oy() {
		return (this.vh - H) / 2;
	}

	reset() {
		this.t = 0;
		this.dist = 0;
		this.lx = LX;
		this.speed = 170;
		this.y = H / 2;
		this.vy = 0;
		this.holding = false;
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
		this.nextObs = 560 + this.lead;
		this.travelled = 0;
		while (this.genX < this.vw + 400) this.gen();
	}

	start() {
		// the menu shows a freshly built world that never updates while idle: play that one instead of rolling a new one
		if (this.state !== 'idle') this.reset();
		this.state = 'play';
	}

	private gap() {
		return Math.max(150, 300 - Math.max(0, this.genX - 500 - this.lead) / 45);
	}

	/** Extend the cave by one segment. The first 600px past Lofi's centre spot are a calm, straight tunnel. */
	private gen() {
		const calm = this.genX < 600 + this.lead;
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

	private crashNow() {
		if (this.crash) return;
		this.crash = 1.1;
		this.state = 'ending';
		this.holding = false;
		this.host.sfx.hit();
		// a small burst of melting ice: shards and water drops, and a faint ring of spray
		const n = reduceMotion ? 3 : 6;
		const piece = (kind: 'shard' | 'drop', sp: number) => {
			const a = rand(0, Math.PI * 2);
			const s = rand(0.4, 1) * sp;
			this.puffs.push({ kind, x: this.lx, y: this.y, vx: Math.cos(a) * s - 30, vy: Math.sin(a) * s - 60, life: 0.8, rot: rand(0, 6.28), spin: rand(-9, 9), size: rand(0.7, 1.2) });
		};
		for (let i = 0; i < n; i++) {
			piece('shard', 150);
			piece('drop', 190);
		}
		this.puffs.push({ kind: 'ring', x: this.lx, y: this.y, vx: 0, vy: 0, life: 0.8, rot: 0, spin: 0, size: 1 });
	}

	private hitsSpike(s: Spike) {
		const sx = s.x - this.dist;
		if (Math.abs(sx - this.lx) > s.w / 2 + R) return false;
		const w = this.wallAt(s.x);
		// The probe is the point of Lofi closest to the spike's wall.
		const probeY = s.fromTop ? this.y - R : this.y + R;
		const along = s.fromTop ? (probeY - w.top) / s.len : (w.bot - probeY) / s.len;
		if (along < 0 || along > 1) return false;
		const half = (1 - along) * (s.w / 2);
		return Math.abs(sx - this.lx) < half + R * 0.6;
	}

	update(dt: number) {
		if (this.state !== 'play' && this.state !== 'ending') return;
		this.t += dt;
		if (this.crash) {
			this.crash -= dt;
			this.vy += 900 * dt;
			this.y += this.vy * dt;
			for (const p of this.puffs) {
				if (p.kind === 'ring') {
					p.life -= dt;
					continue;
				}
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
		// the opening: Lofi eases from the left to the centre while the cave starts slow and eases up to full speed
		const u = Math.min(1, this.t / this.introTime);
		// the cave starts from a standstill the moment Start is pressed and eases smoothly up to full speed
		const scroll = this.speed * dt * u * (2 - u);
		this.lx = LX + this.toCentre * u * (2 - u);
		this.dist += scroll;
		while (this.genX < this.dist + this.vw + 400) this.gen();

		const w = this.wallAt(this.dist + this.lx);
		if (this.y - R < w.top || this.y + R > w.bot) {
			this.crashNow();
			return;
		}
		for (const it of this.items) {
			if (this.hitsSpike(it)) {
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
		if (!reduceMotion) this.trail.push({ x: this.lx - 22, y: this.y + 4, life: 0.5 });
		for (const p of this.trail) {
			p.x -= scroll;
			p.life -= dt;
		}
		this.trail = this.trail.filter((p) => p.life > 0);
		this.texts = updateTexts(this.texts, dt);
		for (const tx of this.texts) tx.x -= scroll * 0.5;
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
			score: this.metres(),
			durationMs: Math.round(this.t * 1000),
			headline: 'Lofi hit the ice',
			stats: [
				{ label: 'Distance', value: `${this.metres()} m` },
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

	/** One icicle. Its root starts inside the wall, which is drawn over it, so it grows out of the ice even on slopes. */
	private drawSpike(c: CanvasRenderingContext2D, it: Item) {
		const sx = it.x - this.dist;
		if (sx < -40 || sx > this.vw + 40) return;
		const w = this.wallAt(it.x);
		const edge = it.fromTop ? w.top : w.bot;
		const into = it.fromTop ? -1 : 1;
		const base = edge + into * 22;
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
		c.moveTo(sx - 4, edge);
		c.lineTo(sx - 1, (edge + tip) / 2);
		c.stroke();
	}

	// ---------- drawing ----------
	/** One piece of the crash burst. Pieces fade and shrink as they melt. */
	private drawPiece(c: CanvasRenderingContext2D, p: Puff) {
		const a = clamp(p.life / 0.4, 0, 1);
		const m = (0.35 + 0.65 * clamp(p.life / 0.8, 0, 1)) * p.size;
		c.save();
		c.globalAlpha = a;
		if (p.kind === 'ring') {
			c.strokeStyle = 'rgba(220,242,255,.55)';
			c.lineWidth = 2;
			c.beginPath();
			c.arc(p.x, p.y, 8 + (0.8 - p.life) * 70, 0, Math.PI * 2);
			c.stroke();
		} else if (p.kind === 'shard') {
			c.translate(p.x, p.y);
			c.rotate(p.rot + (0.8 - p.life) * p.spin);
			c.scale(m, m);
			c.beginPath();
			c.moveTo(0, -7);
			c.lineTo(4, 3);
			c.lineTo(-3, 5);
			c.closePath();
			c.fillStyle = 'rgba(210,240,255,.8)';
			c.fill();
			c.strokeStyle = 'rgba(255,255,255,.9)';
			c.lineWidth = 1;
			c.stroke();
		} else {
			// a drop stretched along its motion, with a glint
			c.translate(p.x, p.y);
			c.rotate(Math.atan2(p.vy, p.vx));
			c.scale(m, m);
			c.beginPath();
			c.moveTo(-9, 0);
			c.quadraticCurveTo(-2, -3.2, 2, -3.2);
			c.arc(2, 0, 3.2, -Math.PI / 2, Math.PI / 2);
			c.quadraticCurveTo(-2, 3.2, -9, 0);
			c.closePath();
			c.fillStyle = 'rgba(180,225,255,.85)';
			c.fill();
			c.fillStyle = 'rgba(255,255,255,.95)';
			c.beginPath();
			c.arc(2.6, -1.2, 1, 0, Math.PI * 2);
			c.fill();
		}
		c.restore();
	}

	/** Diagonal light streaks across the glass walls, locked to the world so they pass by with the cave. Call inside the wall clip. */
	private drawSheen(c: CanvasRenderingContext2D, oy: number) {
		const wx = this.dist + this.travelled;
		const top = -oy - 10;
		const h = this.vh + 20;
		const first = Math.floor((wx - 400) / SHEEN_EVERY);
		const last = first + Math.ceil((this.vw + 800) / SHEEN_EVERY);
		c.save();
		// lean the streaks: x shifts left as y goes down
		c.transform(1, 0, -0.45, 1, 0, 0);
		for (let k = first; k <= last; k++) {
			const x = k * SHEEN_EVERY - wx + hash(k) * SHEEN_EVERY * 0.4;
			// a wide soft streak with a thin one beside it
			for (const [off, w, a] of [
				[0, 70, 0.2],
				[95, 18, 0.16],
			] as const) {
				const g = c.createLinearGradient(x + off, 0, x + off + w, 0);
				g.addColorStop(0, 'rgba(255,255,255,0)');
				g.addColorStop(0.5, `rgba(255,255,255,${a})`);
				g.addColorStop(1, 'rgba(255,255,255,0)');
				c.fillStyle = g;
				c.fillRect(x + off, top, w, h);
			}
		}
		c.restore();
	}

	draw(c: CanvasRenderingContext2D, t: number) {
		const g = c.createLinearGradient(0, 0, 0, this.vh);
		g.addColorStop(0, '#071330');
		g.addColorStop(1, '#22508e');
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
		// icicles first, so the wall covers their roots and they grow out of it
		for (const it of this.items) this.drawSpike(c, it);
		for (const [arr, isTop] of [
			[this.top, true],
			[this.bot, false],
		] as const) {
			c.beginPath();
			c.moveTo(i0 * SEG - this.dist, isTop ? -oy - 10 : H + oy + 10);
			for (let i = i0; i <= i1; i++) c.lineTo(i * SEG - this.dist, arr[i]);
			c.lineTo(i1 * SEG - this.dist, isTop ? -oy - 10 : H + oy + 10);
			c.closePath();
			c.save();
			c.clip();
			// one smooth gradient per wall, fixed in place: lighter towards the cave, deeper towards the screen's edge
			const near = isTop ? H * 0.35 : H * 0.65;
			const deep = isTop ? -oy - 60 : H + oy + 60;
			const grad = c.createLinearGradient(0, near, 0, deep);
			grad.addColorStop(0, GLASS_NEAR);
			grad.addColorStop(1, GLASS_DEEP);
			c.fillStyle = grad;
			c.fillRect(0, -oy - 10, this.vw, this.vh + 20);
			this.drawSheen(c, oy);
			// melting ice edge: a thin film of meltwater just inside the edge
			const into = isTop ? -1 : 1;
			const along = (dy: number) => {
				c.beginPath();
				c.moveTo(i0 * SEG - this.dist - 200, arr[i0] + dy);
				for (let i = i0; i <= i1; i++) c.lineTo(i * SEG - this.dist, arr[i] + dy);
				c.lineTo(i1 * SEG - this.dist + 200, arr[i1] + dy);
			};
			c.lineJoin = 'round';
			along(0);
			c.strokeStyle = 'rgba(200,236,255,.28)';
			c.lineWidth = 20;
			c.stroke();
			c.restore();
			if (isTop) {
				// a soft wavy band of meltwater hanging along the ceiling, locked to the world
				const wx = this.dist + this.travelled;
				const y = (x: number) => this.wallAt(x + this.dist).top;
				c.beginPath();
				c.moveTo(-10, y(-10));
				for (let x = -10; x <= this.vw + 10; x += 6) c.lineTo(x, y(x) + 3 + 2.5 * Math.sin((x + wx) * 0.09) + 1.5 * Math.sin((x + wx) * 0.23));
				for (let x = this.vw + 10; x >= -10; x -= 6) c.lineTo(x, y(x) - 1);
				c.closePath();
				c.fillStyle = 'rgba(200,236,255,.5)';
				c.fill();
			} else {
				// a wet film lying on the floor
				along(-into * 2);
				c.strokeStyle = 'rgba(200,236,255,.45)';
				c.lineWidth = 3;
				c.stroke();
			}
			// the wet edge: a faint dark line on the cave side for contrast, then a thin bright line
			along(-into * 1.6);
			c.strokeStyle = 'rgba(17,26,43,.45)';
			c.lineWidth = 1;
			c.stroke();
			along(0);
			c.strokeStyle = 'rgba(240,250,255,.95)';
			c.lineWidth = 2.5;
			c.stroke();
			c.lineJoin = 'miter';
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
			c.translate(this.lx, this.y);
			c.rotate(tilt);
			// Lofi hangs still under the parachute and tilts with it, holding a line in each hand
			const hang = { arms: 0.95, shadow: false };
			drawLofiArt(c, 0, 18, 0.42, hang);
			c.strokeStyle = '#6b4a2b';
			c.lineWidth = 1.5;
			c.beginPath();
			for (const side of [-1, 1]) {
				const h = lofiHand(0.42, hang, side);
				c.moveTo(h.x, 18 + h.y);
				c.lineTo(0, -48);
			}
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
		}
		for (const p of this.puffs) this.drawPiece(c, p);
		c.globalAlpha = 1;
		drawTexts(c, this.texts);
		c.restore();
		label(c, String(this.metres()), this.vw / 2, 40, 38, COLORS.snow);
		label(c, `${this.metres()} m`, this.vw / 2, 70, 13, COLORS.ice);
	}
}
