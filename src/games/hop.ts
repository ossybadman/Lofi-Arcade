import { Clouds } from './clouds';
import { drawSky, drawSun, ease, glass, lightAt, morningAt } from './dawn';
import { COLORS, drawTexts, ell, label, mod, rand, reduceMotion, showsScore, updateTexts, type FloatText } from './draw';
import { drawFlag } from './flag';
import { drawAdrift, drawBottle } from './litter';
import { drawLofi } from './lofi';
import { drawLofiTree, drawWhiteTree } from './lofi-art';
import { drawMoon, drawStars, makeStars } from './sky';
import { H, W, type Game, type GameHost, type GameState } from './types';

interface Floe {
	id: number;
	x: number;
	baseX: number;
	w: number;
	cracked: boolean;
	drift: number;
	phase: number;
	/** seconds until a cracked floe breaks; -1 = not started */
	crackT: number;
	sinking: boolean;
	sunk: number;
	/** How far off the middle a bottle stands on it, if there is one. */
	bottle: number | null;
}

interface Jump {
	x0: number;
	y0: number;
	d: number;
	h: number;
	u: number;
}

/** Floes are drawn in two passes: the submerged part under the moon's reflection, then the ice above water. */
type FloePart = 'under' | 'top';

/** A ring spreading out on the water surface. */
interface Ring {
	x: number;
	t: number;
}

/** A bottle Lofi has just picked up. */
interface Pick {
	x: number;
	y: number;
	t: number;
}

const LOFI_X = 100;
const MAX_JUMP = 270;
const JUMP_T = 0.62;
/** How near the middle of the ice a landing is Perfect. */
const perfectZone = (w: number) => Math.max(6, w * 0.1);
/** Points for a bottle, how near it Lofi has to land, how wide the ice under one is at least, and how often there is one. */
const BOTTLE = { points: 5, reach: 12, ice: 54, often: 0.36 };
/** How long a bottle takes to go once Lofi has it, in seconds. */
const PICK_T = 0.6;
/** The first jumps of a run show dots along the way Lofi will go. */
const AIM_JUMPS = 10;

/** White pines on the mountain crest: position along the range and relative size. */
const TREES: [number, number][] = [
	[140, 1],
	[860, 1.1],
	[884, 0.8],
];
/** Green pines (the ones from Avalanche Run) in place of some of the white ones: position and relative size. */
const GREEN_TREES: [number, number][] = [
	[168, 0.75],
	[620, 0.9],
];
/** Texture on the mountain, soft snow patches: position along the range, depth below the crest (0 to 1), and size. */
const RIDGE_PATCHES = Array.from({ length: 14 }, () => ({ at: rand(0, 1100), depth: rand(0.2, 0.7), size: rand(18, 40) }));
const stars = makeStars(80);

export class IcebergHop implements Game {
	readonly id = 'hop' as const;
	readonly snowy = false;
	state: GameState = 'idle';
	best = 0;

	private vw = W;
	private vh = H;

	private floes: Floe[] = [];
	private nextId = 0;
	private camX = 0;
	private t = 0;
	private score = 0;
	private combo = 0;
	private bestCombo = 0;
	private perfects = 0;
	private bottles = 0;
	private crossed = 0;
	private jumps = 0;
	private charging = false;
	private charge = 0;
	private jump: Jump | null = null;
	private texts: FloatText[] = [];
	private rings: Ring[] = [];
	private picks: Pick[] = [];
	/** The water is clean up to here, where Lofi has been. */
	private clean = LOFI_X;
	/** How far the morning has come, 0 to 1, and the light it brings. */
	private morning = 0;
	private light = lightAt(0);
	private lit = 0;
	/** Morning clouds, warm on top and rosy underneath. */
	private clouds = new Clouds('255,231,220', '238,170,190');
	/** The ridge's grain texture, and the canvas it was made for. */
	private grain: CanvasPattern | null = null;
	private grainFor: CanvasRenderingContext2D | null = null;
	/** Scratch canvas for drawing Lofi's body under the water. */
	private under: HTMLCanvasElement | null = null;
	private sink = 0;
	private cur = 0;
	private rel = 0;
	private squash = 0;
	private reason = '';
	/** The floe with the flag at the best on it, once settled. */
	private flagId: number | null = null;
	private lx = LOFI_X;
	private ly = this.sea - 8;

	constructor(private host: GameHost) {
		this.reset();
	}

	resize(w: number, h: number) {
		this.vw = w;
		this.vh = h;
	}

	/**
	 * How far across the screen Lofi hops before the camera starts to follow. Phones follow him from
	 * the start; on wider windows he first hops to the middle, then the scene moves with him.
	 */
	private anchor() {
		return this.vw < 700 ? LOFI_X : this.vw * 0.5;
	}

	/** Sea level: keep the water near the bottom of any window. */
	private get sea() {
		return this.vh - 150;
	}

	reset() {
		this.floes = [];
		this.nextId = 0;
		this.camX = 0;
		this.t = 0;
		this.score = 0;
		this.combo = 0;
		this.bestCombo = 0;
		this.perfects = 0;
		this.bottles = 0;
		this.crossed = 0;
		this.jumps = 0;
		this.charging = false;
		this.charge = 0;
		this.jump = null;
		this.texts = [];
		this.rings = [];
		this.picks = [];
		this.clean = LOFI_X;
		this.morning = this.lit = 0;
		this.light = lightAt(0);
		this.sink = 0;
		this.cur = 0;
		this.rel = 0;
		this.squash = 0;
		this.reason = '';
		this.flagId = null;
		this.floes.push(this.makeFloe(LOFI_X, 120, false, 0));
		while (this.floes.length < 7) this.addFloe();
		this.lx = LOFI_X;
		this.ly = this.sea - 8;
	}

	start() {
		// the menu shows a freshly built world that never updates while idle: play that one instead of rolling a new one
		if (this.state !== 'idle') this.reset();
		this.state = 'play';
		// a best so small that its floe is in sight already
		if (this.best) this.plantFlag(this.floes.find((f) => f.id === this.best + 1));
	}

	/** Stand the flag at the best on this floe. Its ice is whole, stays put, and holds nothing else. */
	private plantFlag(f: Floe | undefined) {
		if (!f) return;
		this.flagId = f.id;
		f.x = f.baseX;
		f.cracked = false;
		f.drift = 0;
		f.bottle = null;
	}

	/**
	 * Settle which floe the flag stands on: the one where the best is beaten at the latest, at a point a floe. Perfects bring
	 * more, so it is only settled once that is the next floe out of sight.
	 */
	private settleFlag() {
		if (!this.best || this.flagId !== null) return;
		const next = this.floes.find((f) => f.baseX - f.w / 2 > this.camX + this.vw);
		if (next && this.cur + this.best + 1 - this.score <= next.id) this.plantFlag(next);
	}

	private makeFloe(x: number, w: number, cracked: boolean, drift: number): Floe {
		return { id: this.nextId++, x, baseX: x, w, cracked, drift, phase: rand(0, 6), crackT: -1, sinking: false, sunk: 0, bottle: null };
	}

	private addFloe() {
		const last = this.floes[this.floes.length - 1];
		const n = this.nextId;
		// some ice holds a bottle: never two in a row, and none on the first jump
		const holds = n > 1 && last.bottle === null && Math.random() < BOTTLE.often;
		const w = Math.max(holds ? BOTTLE.ice : 40, rand(72, 112) - n * 1.3);
		const gap = rand(55, 95 + Math.min(65, n * 1.3));
		const x = last.baseX + last.w / 2 + gap + w / 2;
		const cracked = !holds && n > 14 && Math.random() < Math.min(0.3, (n - 10) * 0.012);
		const drift = n > 20 && Math.random() < 0.35 ? rand(12, 26) * (Math.random() < 0.5 ? 1 : -1) : 0;
		const floe = this.makeFloe(x, w, cracked, drift);
		// off to one side, clear of the middle and of the edge
		if (holds) floe.bottle = rand(perfectZone(w) + 10, w / 2 - 10) * (Math.random() < 0.5 ? -1 : 1);
		this.floes.push(floe);
	}

	private power() {
		const p = this.charge % 2;
		return p < 1 ? p : 2 - p;
	}

	private floeY(f: Floe) {
		return this.sea - 8 + Math.sin(this.t * 2 + f.phase) * 2 + f.sunk * 40;
	}

	private text(txt: string, x: number, y: number, col: string, size = 18) {
		this.texts.push({ txt, x, y, col, size, life: 1 });
	}

	private press() {
		if (this.state !== 'play' || this.jump || this.sink || this.charging) return;
		this.charging = true;
		this.charge = 0;
	}

	private release() {
		if (!this.charging) return;
		this.charging = false;
		if (this.state !== 'play' || this.jump || this.sink) return;
		const d = 30 + this.power() * MAX_JUMP;
		this.jump = { x0: this.lx, y0: this.ly, d, u: 0, h: 50 + d * 0.25 };
		// he goes up right through where a word may be
		this.texts = [];
		this.jumps++;
		this.host.sfx.jump();
	}

	private fall(reason: string) {
		this.sink = 1.3;
		this.reason = reason;
		this.state = 'ending';
		this.charging = false;
		this.host.sfx.splash();
		this.splash(this.lx);
	}

	/** A small splash at x on the water: one ring spreading out. */
	private splash(x: number) {
		this.rings.push({ x, t: 0 });
	}

	update(dt: number) {
		if (this.state !== 'play' && this.state !== 'ending') return;
		this.t += dt;
		if (this.charging) this.charge += dt / 1.05;
		if (this.squash > 0) this.squash = Math.max(0, this.squash - dt * 4);
		for (const f of this.floes) {
			if (f.drift) f.x = f.baseX + Math.sin(this.t * 0.9 + f.phase) * f.drift;
			if (f.crackT > 0) {
				f.crackT -= dt;
				if (f.crackT <= 0) {
					f.crackT = 0;
					f.sinking = true;
					this.host.sfx.crack();
					this.splash(f.x);
				}
			}
			if (f.sinking) f.sunk = Math.min(1.5, f.sunk + dt * 0.5);
		}

		if (this.jump) {
			const j = this.jump;
			j.u = Math.min(1, j.u + dt / JUMP_T);
			this.lx = j.x0 + j.d * j.u;
			this.ly = j.y0 - Math.sin(j.u * Math.PI) * j.h;
			if (j.u >= 1) this.land();
		} else if (this.sink > 0) {
			// sink to chin depth, so only his head and raised hands stay above the water
			this.ly = Math.min(this.ly + 60 * dt, this.sea + 64);
		} else {
			const f = this.floes.find((fl) => fl.id === this.cur);
			if (f) {
				this.lx = f.x + this.rel;
				this.ly = this.floeY(f);
				if (f.sunk > 0.15) this.fall('The ice broke under Lofi');
			}
		}

		if (this.sink > 0) {
			this.sink -= dt;
			if (this.sink <= 0) {
				this.finish();
				return;
			}
		}

		this.camX += (Math.max(0, this.lx - this.anchor()) - this.camX) * Math.min(1, dt * 4);
		while (this.floes[this.floes.length - 1].baseX < this.camX + this.vw + 260) this.addFloe();
		this.settleFlag();
		// the water clears behind him, and the morning comes a little at a time
		this.clean += Math.max(0, this.lx - this.clean) * Math.min(1, dt * 3);
		this.morning += (morningAt(this.score) - this.morning) * Math.min(1, dt * 0.7);
		if (Math.abs(this.morning - this.lit) > 0.002) this.light = lightAt((this.lit = this.morning));
		for (const p of this.picks) p.t += dt;
		this.picks = this.picks.filter((p) => p.t < PICK_T);
		this.floes = this.floes.filter((f) => f.baseX + f.w > this.camX - 120 && f.sunk < 1.5);
		for (const r of this.rings) r.t += dt;
		this.rings = this.rings.filter((r) => r.t < 1.4);
		this.texts = updateTexts(this.texts, dt);
	}

	private land() {
		const x = this.lx;
		this.jump = null;
		const f = this.floes.find((fl) => !fl.sinking && Math.abs(x - fl.x) <= fl.w / 2);
		if (!f) {
			this.fall('Splash! Lofi missed the ice');
			return;
		}
		const sfx = this.host.sfx;
		this.ly = this.floeY(f);
		this.squash = 1;
		const prev = this.cur;
		this.cur = f.id;
		this.rel = x - f.x;
		const centered = f.id > prev && Math.abs(this.rel) <= perfectZone(f.w);
		const bottle = !centered && f.bottle !== null && Math.abs(this.rel - f.bottle) <= BOTTLE.reach;
		if (bottle) this.pickUp(f);
		if (f.id <= prev) {
			if (!bottle) sfx.land();
			return;
		}
		const skipped = f.id - prev;
		this.crossed += skipped;
		let pts = skipped;
		if (centered) {
			this.combo++;
			this.perfects++;
			this.bestCombo = Math.max(this.bestCombo, this.combo);
			pts += Math.min(this.combo, 5);
			this.text(this.combo > 1 ? `Perfect ×${this.combo}` : 'Perfect!', x, this.ly - 100, COLORS.gold);
			sfx.perfect(this.combo);
		} else if (!bottle) {
			this.combo = 0;
			sfx.land();
		}
		if (skipped > 1) this.text(`Skipped ${skipped - 1}!`, x, this.ly - 125, COLORS.lofi, 15);
		if (f.cracked && f.crackT < 0) {
			f.crackT = 1.2;
			this.text('Cracking!', x, this.ly - 145, '#ffb0a0', 14);
			sfx.crack();
		}
		this.score += pts;
	}

	/** Take the bottle off this ice. It keeps a combo going, as a Perfect does. */
	private pickUp(f: Floe) {
		if (f.bottle === null) return;
		this.picks.push({ x: f.x + f.bottle, y: this.ly - 19, t: 0 });
		f.bottle = null;
		this.bottles++;
		this.score += BOTTLE.points;
		this.text(`+${BOTTLE.points}`, this.lx, this.ly - 100, COLORS.lofi);
		this.host.sfx.flake();
	}

	private finish() {
		this.state = 'over';
		this.host.onOver({
			game: this.id,
			score: this.score,
			durationMs: Math.round(this.t * 1000),
			headline: this.reason,
			stats: [
				{ label: 'Floes', value: String(this.crossed) },
				{ label: 'Perfects', value: String(this.perfects) },
				{ label: 'Best combo', value: String(this.bestCombo) },
				{ label: 'Bottles', value: String(this.bottles) },
			],
		});
	}

	// ---------- input ----------
	pointerDown() {
		this.press();
	}
	pointerMove() {}
	pointerUp() {
		this.release();
	}
	keyDown(key: string) {
		if (key === ' ' || key === 'Enter' || key === 'ArrowUp') {
			this.press();
			return true;
		}
		return false;
	}
	keyUp(key: string) {
		if (key === ' ' || key === 'Enter' || key === 'ArrowUp') this.release();
	}
	releaseInput() {
		this.charging = false;
	}

	// ---------- drawing ----------
	/**
	 * One iceberg chunk centred on the origin. The 'under' part is the submerged block, drawn below the
	 * moon's reflection; the 'top' part is the angular ice block above the water with a shaded right
	 * face, snow dripping down from the top, and a dark outline.
	 */
	private drawChunk(c: CanvasRenderingContext2D, w: number, part: FloePart) {
		if (part === 'under') {
			// opaque, so the surface waves don't show through; it fades into the deep water
			const g = c.createLinearGradient(0, 16, 0, 40);
			g.addColorStop(0, this.light.iceTop);
			g.addColorStop(1, this.light.iceDeep);
			c.fillStyle = g;
			c.beginPath();
			c.moveTo(-w / 2 + 4, 16);
			c.lineTo(w / 2 - 4, 16);
			c.lineTo(w / 2 - 20, 40);
			c.lineTo(-w / 2 + 20, 40);
			c.closePath();
			c.fill();
			return;
		}
		const body = new Path2D();
		body.moveTo(-w / 2, 16);
		body.lineTo(-w / 2 + 4, -4);
		body.lineTo(-w * 0.2, -10);
		body.lineTo(w * 0.25, -8);
		body.lineTo(w / 2 - 3, -2);
		body.lineTo(w / 2, 16);
		body.closePath();
		c.fillStyle = '#a9d3f2';
		c.fill(body);
		c.save();
		c.clip(body);
		c.fillStyle = 'rgba(40,90,160,.35)';
		c.beginPath();
		c.moveTo(w * 0.25, -12);
		c.lineTo(w * 0.18, 20);
		c.lineTo(w, 20);
		c.lineTo(w, -12);
		c.fill();
		c.fillStyle = '#f4f9ff';
		c.beginPath();
		c.moveTo(-w, -20);
		c.lineTo(-w / 2, -20);
		c.lineTo(-w / 2, 2);
		for (let i = 0; i <= 6; i++) c.lineTo(-w / 2 + (i * w) / 6, i % 2 ? -1 : 5);
		c.lineTo(w, -20);
		c.fill();
		c.restore();
		c.strokeStyle = COLORS.outline;
		c.lineWidth = 2;
		c.lineJoin = 'round';
		c.stroke(body);
	}

	/**
	 * A floe. Cracked floes look whole; once Lofi lands they snap along a clean slanted cut and
	 * the two halves pull apart and tilt, then drift apart and sink with a splash.
	 */
	private drawFloe(c: CanvasRenderingContext2D, f: Floe, part: FloePart) {
		const x = f.x - this.camX;
		const y = this.floeY(f);
		const w = f.w;
		const shake = f.crackT > 0 && !reduceMotion ? rand(-1.5, 1.5) : 0;
		c.save();
		c.translate(x + shake, y);
		// the split line, in units of (width, pixels)
		// a clean, slightly slanted straight cut; it starts above the ice and ends below it so the halves cut cleanly
		const split: [number, number][] = [
			[0.035, -14],
			[-0.025, 22],
		];
		// the edge outline only runs where the cut crosses the ice, from the top edge to the waterline
		const edgeAt = (v: number) => (0.035 + (-0.06 * (v + 14)) / 36) * w;
		const edgeTop = -9.3;
		const edgeBottom = 15.5;
		if (!f.cracked || f.crackT < 0) {
			this.drawChunk(c, w, part);
		} else {
			// p runs 0 to 1 while cracking; the sinking stage carries on from there
			const p = f.sinking ? 1 : 1 - f.crackT / 1.2;
			const gap = 1 + p * 4 + f.sunk * 12;
			const rot = p * 0.06 + f.sunk * 0.16;
			// the water surface in floe coordinates
			const surf = this.sea - y;
			const halves = (pt: FloePart) => {
			for (const side of [-1, 1]) {
				c.save();
				c.translate(side * gap, 0);
				c.rotate(side * rot);
				const half = new Path2D();
				half.moveTo(side * w, -30);
				for (const [u, v] of split) half.lineTo(u * w, v);
				half.lineTo(side * w, 50);
				half.closePath();
				c.save();
				c.clip(half);
				this.drawChunk(c, w, pt);
				c.restore();
				if (pt === 'top') {
					c.strokeStyle = COLORS.outline;
					c.lineWidth = 1.6;
					c.lineCap = 'round';
					c.beginPath();
					c.moveTo(edgeAt(edgeTop), edgeTop);
					c.lineTo(edgeAt(edgeBottom), edgeBottom);
					c.stroke();
				}
				c.restore();
			}
			};
			if (f.sinking && part === 'top') {
				// above the water in full
				c.save();
				c.beginPath();
				c.rect(-w * 2, -200, w * 4, surf + 200);
				c.clip();
				halves('top');
				c.restore();
			} else if (f.sinking) {
				// below the surface, faded as if seen through the water
				c.save();
				c.beginPath();
				c.rect(-w * 2, surf, w * 4, 200);
				c.clip();
				c.globalAlpha = 0.28;
				halves('under');
				halves('top');
				c.restore();
			} else halves(part);
			// ice chips popping out of the split
			if (part === 'top' && !f.sinking && p < 0.8) {
				c.fillStyle = '#dff0ff';
				c.globalAlpha = 1 - p / 0.8;
				for (let i = 0; i < 4; i++) {
					const a = -Math.PI * (0.3 + i * 0.13);
					const r = 6 + p * 26;
					c.fillRect(Math.cos(a) * r * (i % 2 ? 1 : -1) - 2, -12 + Math.sin(a) * r - 2, 4, 4);
				}
				c.globalAlpha = 1;
			}
		}
		// centre marker, hidden once the floe has split
		if (part === 'top' && (!f.cracked || f.crackT < 0)) {
			c.strokeStyle = 'rgba(255,207,92,.55)';
			c.lineWidth = 2;
			c.beginPath();
			c.moveTo(-4, -8);
			c.lineTo(4, -8);
			c.stroke();
		}
		c.restore();
	}

	/** Come up softly at the start of a run, for a flag that stands in sight already. */
	private get soft() {
		return Math.min(1, this.t * 2);
	}

	/**
	 * A tile of tiny light and dark specks, made once and repeated over the ridge as a grain texture.
	 * Dense and low in contrast, so it reads as snow surface rather than stars.
	 */
	private ridgeGrain(c: CanvasRenderingContext2D) {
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

	/** Moon position: high on the right, fixed in the sky. */
	private get moon() {
		return { x: this.vw * 0.78, y: Math.min(120, this.sea * 0.2) };
	}

	/**
	 * One soft, rolling mountain ridge along the horizon, sliding with the camera: bright snow like the
	 * Snowball Stack ground, with its band along the skyline, and no outline.
	 */
	private drawRidge(c: CanvasRenderingContext2D) {
		// k sets how wide the hills are, hk how tall: low and slow so the range feels far away
		const k = Math.min(this.sea * 0.42, 260) / 150;
		const hk = Math.min(this.sea * 0.18, 110) / 150;
		const shift = this.camX * 0.2;
		const ridge = (x: number) => {
			const u = (x + shift) / k;
			return this.sea - hk * (90 + Math.sin(u / 95) * 38 + Math.sin(u / 37 + 1) * 14 + Math.sin(u / 23) * 5);
		};
		const shape = new Path2D();
		shape.moveTo(0, this.sea);
		for (let x = 0; x <= this.vw + 4; x += 4) shape.lineTo(x, ridge(x));
		shape.lineTo(this.vw + 4, this.sea);
		shape.closePath();
		// the same bright snow as the Snowball Stack ground
		c.fillStyle = this.light.snow;
		c.fill(shape);
		// fine snow grain over the whole ridge, sliding with it
		const grain = this.ridgeGrain(c);
		if (grain) {
			grain.setTransform(new DOMMatrix().translateSelf(-shift, 0));
			c.fillStyle = grain;
			c.fill(shape);
		}
		c.save();
		c.clip(shape);
		// a light texture: soft snow patches, sliding with the range
		const period = 1100 * k;
		const marks = (list: { at: number; depth: number; size: number }[], draw: (x: number, y: number, size: number) => void) => {
			for (const m of list) {
				const base = (((m.at * k - shift) % period) + period) % period;
				for (let mx = base - period; mx < this.vw + 50; mx += period) {
					if (mx < -50) continue;
					const top = ridge(mx);
					draw(mx, top + (this.sea - top) * m.depth, m.size);
				}
			}
		};
		c.fillStyle = 'rgba(140,160,195,.16)';
		marks(RIDGE_PATCHES, (x, y, size) => {
			c.beginPath();
			c.ellipse(x, y, size * hk * 1.4, size * hk * 0.45, 0, 0, Math.PI * 2);
			c.ellipse(x + size * hk * 0.7, y - size * hk * 0.15, size * hk * 0.8, size * hk * 0.35, 0, 0, Math.PI * 2);
			c.fill();
		});
		// the Snowball Stack ground's band along the snow's surface
		c.strokeStyle = this.light.skyline;
		c.lineWidth = 4;
		c.lineJoin = 'round';
		c.beginPath();
		for (let x = 0; x <= this.vw + 4; x += 4) {
			if (x) c.lineTo(x, ridge(x) + 2);
			else c.moveTo(x, ridge(x) + 2);
		}
		c.stroke();
		c.restore();

		// a few small pines (the ones from Avalanche Run) on the crest, in little groups:
		// the green ones first so the white ones stand in front of them
		for (const [at, size] of GREEN_TREES) {
			const base = (((at * k - shift) % period) + period) % period;
			for (let tx = base - period; tx < this.vw + 20; tx += period) {
				if (tx < -20) continue;
				drawLofiTree(c, tx, ridge(tx) + 4, size * hk * 0.6);
			}
		}
		for (const [at, size] of TREES) {
			const base = (((at * k - shift) % period) + period) % period;
			for (let tx = base - period; tx < this.vw + 20; tx += period) {
				if (tx < -20) continue;
				drawWhiteTree(c, tx, ridge(tx) + 4, size * hk * 0.6);
			}
		}
	}

	/**
	 * Lofi. In the water, his head and raised hands show above the surface, and the rest of him is
	 * drawn tinted dark blue below it, as if seen through the water, covering any ice behind him.
	 */
	private drawLofi(c: CanvasRenderingContext2D, x: number, t: number, inWater: boolean) {
		if (inWater) {
			const oc = (this.under ??= document.createElement('canvas'));
			if (oc.width !== this.vw * 2 || oc.height !== this.vh * 2) {
				oc.width = this.vw * 2;
				oc.height = this.vh * 2;
			}
			const u = oc.getContext('2d');
			if (u) {
				u.setTransform(2, 0, 0, 2, 0, 0);
				u.clearRect(0, 0, this.vw, this.vh);
				u.globalCompositeOperation = 'source-over';
				this.drawLofiPose(u, x, t, true);
				u.globalCompositeOperation = 'source-atop';
				u.fillStyle = glass(this.light.depths, 0.72);
				u.fillRect(0, 0, this.vw, this.vh);
				c.save();
				c.beginPath();
				c.rect(0, this.sea + 4, this.vw, this.vh);
				c.clip();
				c.drawImage(oc, 0, 0, this.vw, this.vh);
				c.restore();
			}
			c.save();
			c.beginPath();
			c.rect(0, 0, this.vw, this.sea + 4);
			c.clip();
			this.drawLofiPose(c, x, t, true);
			c.restore();
		} else this.drawLofiPose(c, x, t, false);
	}

	private drawLofiPose(c: CanvasRenderingContext2D, x: number, t: number, inWater: boolean) {
		const air = this.jump !== null;
		drawLofi(c, x, this.ly, 0.72, {
			// up in the air and in the water both hands go up
			pose: air || inWater ? 'up' : 'stand',
			squash: this.charging ? this.power() * 0.9 : this.squash * 0.6,
			lean: this.jump ? (this.jump.u - 0.5) * 0.4 : inWater && !reduceMotion ? Math.sin(t * 7) * 0.07 : 0,
			shadow: !air && !inWater,
			t,
		});
	}

	/** The sea: clean behind Lofi, murky ahead of him. By morning all of it has cleared. */
	private drawWater(c: CanvasRenderingContext2D) {
		const { vw, vh, sea, light } = this;
		const deep = c.createLinearGradient(0, sea, 0, vh);
		deep.addColorStop(0, light.far);
		deep.addColorStop(1, light.near);
		c.fillStyle = deep;
		c.fillRect(0, sea, vw, vh - sea);
		if (this.morning > 0.99) return;
		const at = this.clean - this.camX;
		const tint = c.createLinearGradient(at - 435, 0, at + 580, 0);
		tint.addColorStop(0, 'rgba(70,190,232,.5)');
		tint.addColorStop(0.32, 'rgba(66,176,222,.42)');
		tint.addColorStop(0.5, 'rgba(58,110,112,.5)');
		tint.addColorStop(0.68, 'rgba(56,84,72,.76)');
		tint.addColorStop(1, 'rgba(50,72,60,.84)');
		c.globalAlpha = 1 - this.morning;
		c.fillStyle = tint;
		c.fillRect(0, sea, vw, vh - sea);
		c.globalAlpha = 1;
	}

	draw(c: CanvasRenderingContext2D, t: number) {
		c.globalAlpha = 1;
		const tt = reduceMotion ? 0 : t;
		const { light, morning } = this;
		drawSky(c, light, this.vw, this.sea);
		// stars drift with the camera, slower than the mountains, wrapping around the window; they and the moon fade at first light
		const starlight = 1 - ease(morning, 0, 0.55);
		if (starlight > 0) drawStars(c, stars, t, (s) => [mod(s.x * this.vw - this.camX * 0.08, this.vw), s.y * this.sea * 0.75], starlight);
		const m = this.moon;
		const moonlight = 1 - ease(morning, 0.15, 0.6);
		if (moonlight > 0) {
			c.globalAlpha = moonlight;
			drawMoon(c, m.x, m.y);
			c.globalAlpha = 1;
		}
		// the sun comes up behind the mountain, under where the moon was
		const risen = ease(morning, 0.45, 1);
		drawSun(c, m.x, this.sea, risen, ease(morning, 0.2, 0.9));
		const cloudy = ease(morning, 0.48, 0.76);
		if (cloudy > 0) this.clouds.draw(c, this.vw, this.vh, this.sea / 2 - 1228, 1335, tt - this.camX * 0.0036, cloudy);

		// one soft mountain ridge sliding with the camera
		this.drawRidge(c);

		this.drawWater(c);
		c.strokeStyle = light.horizon;
		c.lineWidth = 2.5;
		c.beginPath();
		c.moveTo(0, this.sea);
		c.lineTo(this.vw, this.sea);
		c.stroke();

		// ripple lines drifting with the camera and the current; each fades out softly at both ends
		c.lineCap = 'round';
		c.lineWidth = 1.6;
		for (let row = 0; row < 7; row++) {
			const y = this.sea + 16 + row * 24;
			if (y > this.vh) break;
			const step = 110 + row * 20;
			const off = (((this.camX * (0.5 + row * 0.1) + tt * 12) % step) + step) % step;
			const tint = row % 2 ? light.trough : light.crest;
			const peak = row % 2 ? 0.4 : 0.16;
			for (let x = -off + (row % 3) * 30; x < this.vw + step; x += step) {
				const rg = c.createLinearGradient(x, 0, x + 60, 0);
				rg.addColorStop(0, glass(tint, 0));
				rg.addColorStop(0.5, glass(tint, peak));
				rg.addColorStop(1, glass(tint, 0));
				c.strokeStyle = rg;
				c.beginPath();
				c.moveTo(x, y);
				c.quadraticCurveTo(x + 30, y - 2.5, x + 60, y);
				c.stroke();
			}
		}
		// layers: waves, submerged ice, moonlight, rings, ice above water, then Lofi in front
		for (const f of this.floes) this.drawFloe(c, f, 'under');

		// the moon or the sun on the water: a faint glow column with thin strips that fade out at their ends
		const shine = Math.max(moonlight, risen);
		const waterH = Math.max(1, this.vh - this.sea);
		// the glow is a soft tall oval that fades out on every side, so it has no box edges
		c.save();
		c.translate(m.x, this.sea);
		c.scale(1, Math.max(1, waterH / 90));
		const col = c.createRadialGradient(0, 0, 0, 0, 0, 90);
		col.addColorStop(0, glass(light.gleam, 0.08 * shine));
		col.addColorStop(0.6, glass(light.gleam, 0.03 * shine));
		col.addColorStop(1, glass(light.gleam, 0));
		c.fillStyle = col;
		c.beginPath();
		c.arc(0, 0, 90, 0, Math.PI);
		c.fill();
		c.restore();
		for (let i = 0, y = this.sea + 4; y < this.vh; i++, y += 6) {
			const d = (y - this.sea) / waterH;
			const w = (44 + d * 100) * (0.65 + 0.35 * Math.sin(tt * 0.9 + i * 1.7));
			const x = m.x + Math.sin(tt * 0.6 + i * 0.8) * (6 + d * 14);
			const strip = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
			strip.addColorStop(0, glass(light.gleam, 0));
			strip.addColorStop(0.5, glass(light.gleam, (0.42 - d * 0.28) * shine));
			strip.addColorStop(1, glass(light.gleam, 0));
			c.fillStyle = strip;
			c.beginPath();
			c.ellipse(x, y, w / 2, 1.6, 0, 0, Math.PI * 2);
			c.fill();
		}

		for (const r of this.rings) {
			if (r.t < 0) continue;
			const k = r.t / 1.4;
			c.globalAlpha = (1 - k) * 0.7;
			c.strokeStyle = '#dcefff';
			c.lineWidth = 2;
			c.beginPath();
			c.ellipse(r.x - this.camX, this.sea + 3, 16 + k * 90, 4 + k * 10, 0, 0, Math.PI * 2);
			c.stroke();
		}
		c.globalAlpha = 1;
		const x = this.lx - this.camX;
		// once Lofi falls in he stays in the water, also behind the game over card
		const inWater = this.sink > 0 || this.reason !== '';
		for (const f of this.floes) {
			this.drawFloe(c, f, 'top');
			if (f.bottle !== null) drawBottle(c, f.x - this.camX + f.bottle, this.floeY(f) - 19, 0.95, f.bottle > 0 ? 0.08 : -0.08);
			if (f.id !== this.flagId) continue;
			c.save();
			c.globalAlpha = this.soft;
			drawFlag(c, f.x - this.camX + f.w * 0.3, this.floeY(f) - 3, 0.8, t);
			c.restore();
		}

		if (this.charging && this.jumps < AIM_JUMPS) {
			const d = 30 + this.power() * MAX_JUMP;
			const h = 50 + d * 0.25;
			c.fillStyle = 'rgba(255,207,92,.8)';
			for (let i = 1; i <= 12; i++) {
				const u = i / 12;
				ell(c, this.lx - this.camX + d * u, this.ly - Math.sin(u * Math.PI) * h, 2.5, 2.5);
			}
		}

		this.drawLofi(c, x, t, inWater);
		// a bottle he has picked up goes up and fades
		for (const p of this.picks) {
			const k = p.t / PICK_T;
			c.globalAlpha = 1 - ease(k, 0.55, 1);
			drawBottle(c, p.x - this.camX, p.y - 84 * k * (2 - k), 0.95, k * 0.6);
		}
		c.globalAlpha = 1;
		drawAdrift(c, this.vw, this.sea, this.camX, this.clean - this.camX, morning, t);
		if (this.charging) {
			const p = this.power();
			const bx = x - 26;
			const by = this.ly - 102;
			c.fillStyle = 'rgba(12,26,51,.8)';
			c.fillRect(bx - 2, by - 2, 56, 10);
			c.fillStyle = p > 0.85 ? COLORS.ember : p > 0.5 ? COLORS.gold : COLORS.lofi;
			c.fillRect(bx, by, 52 * p, 6);
		}
		c.save();
		c.translate(-this.camX, 0);
		drawTexts(c, this.texts);
		c.restore();
		if (showsScore(this.state)) {
			label(c, String(this.score), this.vw / 2, 40, 38, COLORS.score);
			if (this.combo > 1) label(c, `combo ×${this.combo}`, this.vw / 2, 72, 14, COLORS.gold);
		}
	}
}
