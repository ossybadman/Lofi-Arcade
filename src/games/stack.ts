import { COLORS, FONT, Snowfall, clamp, drawTexts, ell, label, mod, rand, updateTexts, type FloatText } from './draw';
import { drawLofiArt } from './lofi-art';
import { H, W, type Game, type GameHost, type GameState } from './types';

interface Ball {
	x: number;
	y: number;
	r: number;
	a: number;
	golden: boolean;
}

interface Loose extends Ball {
	vx: number;
	vy: number;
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

/** Stars as fractions of the view, so they fill any window size. */
const stars = Array.from({ length: 320 }, () => ({ x: Math.random(), y: Math.random(), r: rand(0.5, 1.6), tw: rand(0, 6) }));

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
	private score = 0;
	private streak = 0;
	private bestStreak = 0;
	private perfects = 0;
	private loose: Loose[] = [];
	private texts: FloatText[] = [];
	private endT = 0;
	private reason = '';
	private cheer = 0;
	private t = 0;
	private wind = 0;
	private snow = new Snowfall();
	private vw = W;
	private vh = H;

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
		this.score = 0;
		this.streak = 0;
		this.bestStreak = 0;
		this.perfects = 0;
		this.loose = [];
		this.texts = [];
		this.endT = 0;
		this.reason = '';
		this.cheer = 0;
		this.t = 0;
		this.wind = 0;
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
				d.vx += this.wind * dt;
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
					this.loose.push({ ...d, y: G - d.r, vx: Math.sign(dx) * 60, vy: -80 });
					this.fail('Missed the tower');
				}
			}
		} else {
			this.endT -= dt;
			if (this.endT <= 0) {
				this.finish();
				return;
			}
		}
		for (const b of this.loose) {
			b.vy += GRAVITY * dt;
			b.x += b.vx * dt;
			b.y += b.vy * dt;
			b.a += (b.vx * dt) / b.r;
			if (b.y > G - b.r) {
				b.y = G - b.r;
				b.vy *= -0.3;
				b.vx *= 0.97;
			}
		}
		// keep the top of the tower about 300px from the top of the window
		const camTarget = Math.min(0, this.top().y + this.offset().oy - 300);
		this.cam += (camTarget - this.cam) * Math.min(1, dt * 4);
		if (this.cheer > 0) this.cheer = Math.max(0, this.cheer - dt * 1.2);
		this.texts = updateTexts(this.texts, dt);
	}

	private land(d: Drop, top: Ball, dx: number, sum: number, restY: number) {
		const sfx = this.host.sfx;
		this.drop = null;
		if (Math.abs(dx) > sum * 0.62) {
			this.loose.push({ ...d, y: restY, vx: Math.sign(dx) * 170, vy: -120 });
			this.fail('It rolled right off');
			return;
		}
		let x = d.x;
		let y = restY;
		let points = 1;
		const perfect = Math.abs(dx) < 5;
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
		this.balls.push({ x, y, r: d.r, a: rand(0, 6), golden: d.golden });

		const n = this.balls.length - 1;
		this.swingR = Math.max(22, 42 - n * 0.9);
		if (perfect && this.streak % 3 === 0) {
			this.swingR = Math.min(42, this.swingR + 4);
			this.text('Bigger ball!', W / 2, y - 80, COLORS.lofi, 15);
		}
		this.swingSpeed = Math.min(3.8, 1.6 + n * 0.09);
		if (n >= 12 && n % 5 === 2) {
			// ramps to 90 by ball 28, then keeps creeping up so even a perfect run ends eventually
			const strength = Math.min(90, (n - 10) * 5) + Math.max(0, n - 28) * 3;
			this.wind = rand(-1, 1) * strength;
			if (Math.abs(this.wind) > 15) this.text(this.wind > 0 ? 'Wind → ' : ' ← Wind', W / 2, 120, COLORS.ice, 16);
		}
		this.checkBalance();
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
				falling.forEach((f, i) => this.loose.push({ ...f, vx: dir * (70 + i * 35), vy: -60 - i * 10 }));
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
	private snowball(c: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, golden: boolean) {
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

		// aurora (plain blending: the additive 'lighter' mode was a heavy full width pass on phone GPUs)
		c.save();
		for (let k = 0; k < 2; k++) {
			const baseY = 90 + k * 40 - cam * 0.15;
			const ag = c.createLinearGradient(0, baseY - 50, 0, baseY + 40);
			ag.addColorStop(0, 'rgba(98,182,255,0)');
			ag.addColorStop(0.5, k ? 'rgba(120,230,200,.16)' : 'rgba(98,182,255,.18)');
			ag.addColorStop(1, 'rgba(98,182,255,0)');
			c.fillStyle = ag;
			c.beginPath();
			c.moveTo(0, baseY + 40);
			for (let x = 0; x <= vw + 12; x += 12) c.lineTo(x, baseY + Math.sin(x / 50 + t * 0.5 + k * 2) * 18);
			c.lineTo(vw + 12, baseY + 40);
			c.closePath();
			c.fill();
		}
		c.restore();

		// mountains, a 360 wide range repeated across the window (it starts and ends at the same height)
		const my = G + oy - cam * 0.5;
		for (let mx = mod(ox, W) - W; mx < vw; mx += W) {
			c.save();
			c.translate(mx, 0);
			c.fillStyle = '#1d3a66';
			c.beginPath();
			c.moveTo(0, my);
			c.lineTo(0, my - 150);
			c.lineTo(70, my - 160);
			c.lineTo(130, my - 100);
			c.lineTo(200, my - 190);
			c.lineTo(280, my - 110);
			c.lineTo(W, my - 150);
			c.lineTo(W, my);
			c.closePath();
			c.fill();
			c.fillStyle = '#dce8f7';
			c.beginPath();
			c.moveTo(52, my - 138);
			c.lineTo(70, my - 160);
			c.lineTo(88, my - 142);
			c.lineTo(76, my - 146);
			c.closePath();
			c.fill();
			c.beginPath();
			c.moveTo(178, my - 164);
			c.lineTo(200, my - 190);
			c.lineTo(224, my - 162);
			c.lineTo(206, my - 168);
			c.closePath();
			c.fill();
			c.restore();
		}

		c.save();
		c.translate(ox, oy - cam);
		c.fillStyle = '#e8f1fc';
		c.fillRect(-ox - 10, G, vw + 20, vh + 400);
		c.fillStyle = '#c9dbf0';
		c.fillRect(-ox - 10, G, vw + 20, 4);

		// height markers
		c.setLineDash([4, 6]);
		c.strokeStyle = 'rgba(207,230,255,.22)';
		c.lineWidth = 1;
		c.font = `600 11px ${FONT}`;
		c.fillStyle = 'rgba(207,230,255,.6)';
		c.textAlign = 'left';
		c.textBaseline = 'bottom';
		for (let m = 1; G - m * 100 > cam - oy - 20; m++) {
			const y = G - m * 100;
			if (y > cam - oy + vh) continue;
			c.beginPath();
			c.moveTo(-ox, y);
			c.lineTo(vw - ox, y);
			c.stroke();
			c.fillText(`${m} m`, 6, y - 3);
		}
		c.setLineDash([]);

		const ending = this.state === 'ending' || this.state === 'over';
		drawLofiArt(c, W / 2 - 112, G + 2, 0.85, {
			t,
			arms: ending ? 0.15 : this.cheer > 0 ? 0.6 + 0.4 * Math.sin(t * 16) : 0.05,
			bob: this.state === 'play',
			flip: true,
		});

		for (const b of this.balls) this.snowball(c, b.x, b.y, b.r, b.a, b.golden);
		for (const b of this.loose) this.snowball(c, b.x, b.y, b.r, b.a, b.golden);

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
				c.strokeStyle = 'rgba(207,230,255,.35)';
				c.beginPath();
				c.moveTo(p.x, p.y - p.r - 60);
				c.lineTo(p.x, p.y - p.r);
				c.stroke();
				this.snowball(c, p.x, p.y, p.r, t, this.nextGolden());
			}
		}
		drawTexts(c, this.texts);
		c.restore();

		this.snow.draw(c, t, dt, 0, 'rgba(255,255,255,.75)', vw, vh);

		label(c, String(this.score), vw / 2, 40, 42, COLORS.snow);
		if (this.streak > 1) label(c, `streak ×${this.streak}`, vw / 2, 72, 14, COLORS.gold);
		if (Math.abs(this.wind) > 15 && this.state === 'play') {
			const dir = Math.sign(this.wind);
			const len = clamp(Math.abs(this.wind) / 2, 12, 40);
			c.strokeStyle = COLORS.ice;
			c.lineWidth = 3;
			c.lineCap = 'round';
			const x0 = vw / 2 + 150;
			c.beginPath();
			c.moveTo(x0 - (dir * len) / 2, 30);
			c.lineTo(x0 + (dir * len) / 2, 30);
			c.lineTo(x0 + (dir * len) / 2 - dir * 7, 24);
			c.moveTo(x0 + (dir * len) / 2, 30);
			c.lineTo(x0 + (dir * len) / 2 - dir * 7, 36);
			c.stroke();
			label(c, 'WIND', x0, 48, 11, COLORS.ice);
		}
	}
}
