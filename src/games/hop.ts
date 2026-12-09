import { COLORS, clamp, drawTexts, ell, label, rand, reduceMotion, updateTexts, type FloatText } from './draw';
import { drawLofiArt } from './lofi-art';
import { H, W, type Game, type GameHost, type GameState } from './types';

interface Floe {
	id: number;
	x: number;
	baseX: number;
	w: number;
	fish: boolean;
	cracked: boolean;
	drift: number;
	phase: number;
	/** seconds until a cracked floe breaks; -1 = not started */
	crackT: number;
	sinking: boolean;
	sunk: number;
}

interface Jump {
	x0: number;
	y0: number;
	d: number;
	h: number;
	u: number;
}

interface Drop {
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	col: string;
}

const LOFI_X = 100;
const MAX_JUMP = 270;
const JUMP_T = 0.62;

/** Stars as fractions of the sky, so they fill any window size. */
const stars = Array.from({ length: 80 }, () => ({ x: rand(0, 1), y: rand(0, 1), r: rand(0.5, 1.5), tw: rand(0, 6) }));
const bergs = Array.from({ length: 6 }, (_, i) => ({ x: i * 140 + rand(0, 60), w: rand(60, 130), h: rand(30, 80) }));

export class IcebergHop implements Game {
	readonly id = 'hop' as const;
	state: GameState = 'idle';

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
	private crossed = 0;
	private fishCaught = 0;
	private jumps = 0;
	private charging = false;
	private charge = 0;
	private jump: Jump | null = null;
	private texts: FloatText[] = [];
	private drops: Drop[] = [];
	private sink = 0;
	private cur = 0;
	private rel = 0;
	private squash = 0;
	private reason = '';
	private lx = LOFI_X;
	private ly = this.sea - 8;

	constructor(private host: GameHost) {
		this.reset();
	}

	resize(w: number, h: number) {
		this.vw = w;
		this.vh = h;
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
		this.crossed = 0;
		this.fishCaught = 0;
		this.jumps = 0;
		this.charging = false;
		this.charge = 0;
		this.jump = null;
		this.texts = [];
		this.drops = [];
		this.sink = 0;
		this.cur = 0;
		this.rel = 0;
		this.squash = 0;
		this.reason = '';
		this.floes.push(this.makeFloe(LOFI_X, 120, false, false, 0));
		while (this.floes.length < 7) this.addFloe();
		this.lx = LOFI_X;
		this.ly = this.sea - 8;
	}

	start() {
		// the menu shows a freshly built world that never updates while idle: play that one instead of rolling a new one
		if (this.state !== 'idle') this.reset();
		this.state = 'play';
	}

	private makeFloe(x: number, w: number, fish: boolean, cracked: boolean, drift: number): Floe {
		return { id: this.nextId++, x, baseX: x, w, fish, cracked, drift, phase: rand(0, 6), crackT: -1, sinking: false, sunk: 0 };
	}

	private addFloe() {
		const last = this.floes[this.floes.length - 1];
		const n = this.nextId;
		const w = Math.max(40, rand(72, 112) - n * 1.3);
		const gap = rand(60, 115 + Math.min(70, n * 2.2));
		const x = last.baseX + last.w / 2 + gap + w / 2;
		const cracked = n > 8 && Math.random() < Math.min(0.35, n * 0.015);
		const drift = n > 12 && Math.random() < 0.35 ? rand(12, 26) * (Math.random() < 0.5 ? 1 : -1) : 0;
		this.floes.push(this.makeFloe(x, w, n > 1 && Math.random() < 0.25, cracked, drift));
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
		this.jumps++;
		this.host.sfx.jump();
	}

	private fall(reason: string) {
		this.sink = 1.3;
		this.reason = reason;
		this.state = 'ending';
		this.charging = false;
		this.host.sfx.splash();
		const n = reduceMotion ? 8 : 24;
		for (let i = 0; i < n; i++) {
			this.drops.push({ x: this.lx, y: this.sea, vx: rand(-90, 90), vy: rand(-260, -80), life: 0.8, col: i % 3 ? COLORS.ice : '#ffffff' });
		}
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
				}
			}
			if (f.sinking) f.sunk = Math.min(1.5, f.sunk + dt * 1.2);
		}

		if (this.jump) {
			const j = this.jump;
			j.u = Math.min(1, j.u + dt / JUMP_T);
			this.lx = j.x0 + j.d * j.u;
			this.ly = j.y0 - Math.sin(j.u * Math.PI) * j.h;
			if (j.u >= 1) this.land();
		} else if (this.sink > 0) {
			// sink to chin depth, so only his head and raised hands stay above the water
			this.ly = Math.min(this.ly + 60 * dt, this.sea + 52);
		} else {
			const f = this.floes.find((fl) => fl.id === this.cur);
			if (f) {
				this.lx = f.x + this.rel;
				this.ly = this.floeY(f);
				if (f.sunk > 0.35) this.fall('The ice broke under Lofi');
			}
		}

		if (this.sink > 0) {
			this.sink -= dt;
			if (this.sink <= 0) {
				this.finish();
				return;
			}
		}

		this.camX += (this.lx - LOFI_X - this.camX) * Math.min(1, dt * 4);
		while (this.floes[this.floes.length - 1].baseX < this.camX + this.vw + 260) this.addFloe();
		this.floes = this.floes.filter((f) => f.baseX + f.w > this.camX - 120 && f.sunk < 1.5);
		for (const p of this.drops) {
			p.vy += 600 * dt;
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			p.life -= dt;
		}
		this.drops = this.drops.filter((p) => p.life > 0);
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
		if (f.id <= prev) {
			sfx.land();
			return;
		}
		const skipped = f.id - prev;
		this.crossed += skipped;
		let pts = skipped;
		if (Math.abs(x - f.x) <= Math.max(6, f.w * 0.1)) {
			this.combo++;
			this.perfects++;
			this.bestCombo = Math.max(this.bestCombo, this.combo);
			pts += Math.min(this.combo, 5);
			this.text(this.combo > 1 ? `Perfect ×${this.combo}` : 'Perfect!', x, this.ly - 100, COLORS.gold);
			sfx.perfect(this.combo);
		} else {
			this.combo = 0;
			sfx.land();
		}
		if (skipped > 1) this.text(`Skipped ${skipped - 1}!`, x, this.ly - 125, COLORS.lofi, 15);
		if (f.fish) {
			f.fish = false;
			this.fishCaught++;
			pts += 5;
			this.text('+5 fish', x, this.ly - 75, COLORS.ember, 15);
			sfx.flake();
		}
		if (f.cracked && f.crackT < 0) {
			f.crackT = 1.2;
			this.text('Cracking!', x, this.ly - 145, '#ffb0a0', 14);
			sfx.crack();
		}
		this.score += pts;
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
				{ label: 'Fish', value: String(this.fishCaught) },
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
	private drawFloe(c: CanvasRenderingContext2D, f: Floe) {
		const x = f.x - this.camX;
		const y = this.floeY(f);
		const w = f.w;
		const shake = f.crackT > 0 && !reduceMotion ? rand(-1.5, 1.5) : 0;
		c.save();
		c.translate(x + shake, y);
		c.fillStyle = 'rgba(120,190,235,.35)';
		c.beginPath();
		c.moveTo(-w / 2 + 4, 8);
		c.lineTo(w / 2 - 4, 8);
		c.lineTo(w / 2 - 14, 34);
		c.lineTo(-w / 2 + 14, 34);
		c.closePath();
		c.fill();
		c.fillStyle = '#9fd0f0';
		c.strokeStyle = COLORS.outline;
		c.lineWidth = 2;
		c.beginPath();
		c.moveTo(-w / 2, 0);
		c.lineTo(w / 2, 0);
		c.lineTo(w / 2 - 6, 10);
		c.lineTo(-w / 2 + 6, 10);
		c.closePath();
		c.fill();
		c.stroke();
		c.fillStyle = '#eef7ff';
		c.beginPath();
		c.moveTo(-w / 2, 0);
		c.quadraticCurveTo(-w / 4, -7, 0, -6);
		c.quadraticCurveTo(w / 4, -7, w / 2, 0);
		c.closePath();
		c.fill();
		c.stroke();
		if (f.cracked) {
			c.strokeStyle = f.crackT >= 0 ? '#c0392b' : '#4a6d8c';
			c.lineWidth = 1.5;
			c.beginPath();
			c.moveTo(-w * 0.2, -5);
			c.lineTo(-w * 0.05, 2);
			c.lineTo(-w * 0.12, 9);
			c.moveTo(w * 0.15, -5);
			c.lineTo(w * 0.05, 3);
			c.lineTo(w * 0.18, 9);
			c.stroke();
		}
		c.strokeStyle = 'rgba(255,207,92,.55)';
		c.lineWidth = 2;
		c.beginPath();
		c.moveTo(-4, -4);
		c.lineTo(4, -4);
		c.stroke();
		if (f.fish) {
			c.fillStyle = COLORS.ember;
			ell(c, w * 0.25, -10, 8, 4.5);
			c.beginPath();
			c.moveTo(w * 0.25 + 6, -10);
			c.lineTo(w * 0.25 + 13, -15);
			c.lineTo(w * 0.25 + 13, -5);
			c.closePath();
			c.fill();
			c.fillStyle = COLORS.outline;
			ell(c, w * 0.25 - 4, -11, 1.2, 1.2);
		}
		c.restore();
	}

	draw(c: CanvasRenderingContext2D, t: number) {
		const g = c.createLinearGradient(0, 0, 0, this.sea);
		g.addColorStop(0, '#0a1530');
		g.addColorStop(1, '#3d669e');
		c.fillStyle = g;
		c.fillRect(0, 0, this.vw, this.sea + 20);
		for (const s of stars) {
			c.globalAlpha = 0.4 + 0.5 * Math.sin(t * 2 + s.tw);
			c.fillStyle = '#ffffff';
			ell(c, s.x * this.vw, s.y * (this.sea - 60), s.r, s.r);
		}
		c.globalAlpha = 1;
		c.fillStyle = 'rgba(255,214,150,.9)';
		ell(c, this.vw - 70, 90, 22, 22);
		c.fillStyle = '#2c4f80';
		for (const b of bergs) {
			const span = Math.max(840, this.vw + 240);
			const x = (((b.x - this.camX * 0.25) % span) + span) % span - 120;
			c.beginPath();
			c.moveTo(x, this.sea);
			c.lineTo(x + b.w * 0.3, this.sea - b.h);
			c.lineTo(x + b.w * 0.55, this.sea - b.h * 0.7);
			c.lineTo(x + b.w * 0.75, this.sea - b.h * 0.9);
			c.lineTo(x + b.w, this.sea);
			c.closePath();
			c.fill();
		}
		const sg = c.createLinearGradient(0, this.sea, 0, this.vh);
		sg.addColorStop(0, '#1d5b8f');
		sg.addColorStop(1, '#0b2a4d');
		c.fillStyle = sg;
		c.fillRect(0, this.sea, this.vw, this.vh - this.sea);
		c.strokeStyle = 'rgba(207,230,255,.25)';
		c.lineWidth = 2;
		for (let row = 0; row < 5; row++) {
			const y = this.sea + 18 + row * 28;
			const off = (this.camX * (0.6 + row * 0.1) + t * 20) % 40;
			c.beginPath();
			for (let x = -off; x < this.vw + 40; x += 40) {
				c.moveTo(x, y);
				c.quadraticCurveTo(x + 10, y - 4, x + 20, y);
			}
			c.stroke();
		}
		for (const f of this.floes) this.drawFloe(c, f);

		if (this.charging && this.jumps < 3) {
			const d = 30 + this.power() * MAX_JUMP;
			const h = 50 + d * 0.25;
			c.fillStyle = 'rgba(255,207,92,.8)';
			for (let i = 1; i <= 12; i++) {
				const u = i / 12;
				ell(c, this.lx - this.camX + d * u, this.ly - Math.sin(u * Math.PI) * h, 2.5, 2.5);
			}
		}

		const x = this.lx - this.camX;
		// once Lofi falls in he stays in the water, also behind the game over card
		const inWater = this.sink > 0 || this.reason !== '';
		if (inWater) {
			c.save();
			c.beginPath();
			c.rect(0, 0, this.vw, this.sea + 4);
			c.clip();
		}
		const air = this.jump !== null;
		drawLofiArt(c, x, this.ly, 0.62, {
			t,
			squash: this.charging ? this.power() * 0.9 : this.squash * 0.6,
			// in the water both hands go up, waving a little
			arms: inWater ? 0.92 + (reduceMotion ? 0 : Math.sin(t * 14) * 0.08) : air ? 0.9 : this.charging ? 0.15 : 0,
			shadow: !air && !inWater,
			lean: this.jump ? (this.jump.u - 0.5) * 0.4 : 0,
		});
		if (inWater) c.restore();
		for (const p of this.drops) {
			c.globalAlpha = clamp(p.life / 0.4, 0, 1);
			c.fillStyle = p.col;
			ell(c, p.x - this.camX, p.y, 3, 3);
		}
		c.globalAlpha = 1;

		if (this.charging) {
			const p = this.power();
			const bx = x - 26;
			const by = this.ly - 92;
			c.fillStyle = 'rgba(12,26,51,.8)';
			c.fillRect(bx - 2, by - 2, 56, 10);
			c.fillStyle = p > 0.85 ? COLORS.ember : p > 0.5 ? COLORS.gold : COLORS.lofi;
			c.fillRect(bx, by, 52 * p, 6);
		}
		c.save();
		c.translate(-this.camX, 0);
		drawTexts(c, this.texts);
		c.restore();
		label(c, String(this.score), this.vw / 2, 40, 40, COLORS.snow);
		if (this.combo > 1) label(c, `combo ×${this.combo}`, this.vw / 2, 72, 14, COLORS.gold);
	}
}
