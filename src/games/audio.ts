import { Music } from './music';

/** Small synthesized sound effects and background music, so the game ships no audio files. */
export class Sfx {
	private ctx: AudioContext | null = null;
	private master: GainNode | null = null;
	private music: Music | null = null;
	private ducked = false;
	/** Sound effects off. */
	muted = false;
	private _musicOn = true;

	constructor(muted = false, musicOn = true) {
		this.muted = muted;
		this._musicOn = musicOn;
		// stop the music while the page is hidden, and pick it up again on return
		document.addEventListener('visibilitychange', () => {
			if (!this.ctx) return;
			if (document.hidden) void this.ctx.suspend();
			else void this.ctx.resume();
		});
	}

	get musicOn() {
		return this._musicOn;
	}

	set musicOn(on: boolean) {
		this._musicOn = on;
		if (on) this.music?.start();
		else this.music?.stop();
	}

	/** Must be called from a user gesture before sounds can play. Starts the music on first call. */
	unlock() {
		if (!this.ctx) {
			const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
			if (!Ctor) return;
			this.ctx = new Ctor();
			// everything ends in a soft limiter, so effects on top of the music never clip
			const limiter = this.ctx.createDynamicsCompressor();
			limiter.threshold.value = -6;
			limiter.knee.value = 6;
			limiter.ratio.value = 12;
			limiter.attack.value = 0.003;
			limiter.release.value = 0.2;
			limiter.connect(this.ctx.destination);
			// effects pass through a warm low pass that takes the harsh top end off every sound
			const warm = this.ctx.createBiquadFilter();
			warm.type = 'lowpass';
			warm.frequency.value = 3800;
			warm.Q.value = 0.5;
			warm.connect(limiter);
			this.master = this.ctx.createGain();
			this.master.gain.value = 1.4;
			this.master.connect(warm);
			this.music = new Music(this.ctx, limiter);
			this.music.duck(this.ducked);
			if (this._musicOn) this.music.start();
		}
		if (this.ctx.state === 'suspended') void this.ctx.resume();
	}

	/** Muffle the music while paused or on the results screen. */
	duck(on: boolean) {
		this.ducked = on;
		this.music?.duck(on);
	}

	private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.5, slideTo?: number, delay = 0) {
		if (this.muted || !this.ctx || !this.master) return;
		const t0 = this.ctx.currentTime + delay;
		const osc = this.ctx.createOscillator();
		const g = this.ctx.createGain();
		osc.type = type;
		osc.frequency.setValueAtTime(freq, t0);
		if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
		// a slightly slower attack removes the click at the start of each note
		g.gain.setValueAtTime(0.0001, t0);
		g.gain.exponentialRampToValueAtTime(vol, t0 + 0.018);
		g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
		osc.connect(g).connect(this.master);
		osc.start(t0);
		osc.stop(t0 + dur + 0.02);
	}

	private noise(dur: number, vol = 0.4, filterFreq = 1200, delay = 0) {
		if (this.muted || !this.ctx || !this.master) return;
		const t0 = this.ctx.currentTime + delay;
		const len = Math.floor(this.ctx.sampleRate * dur);
		const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
		const data = buf.getChannelData(0);
		// fade in over the first few milliseconds, then out, so noise hits start soft
		const fadeIn = Math.min(len, Math.floor(this.ctx.sampleRate * 0.006));
		for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) * (i < fadeIn ? i / fadeIn : 1);
		const src = this.ctx.createBufferSource();
		src.buffer = buf;
		const f = this.ctx.createBiquadFilter();
		f.type = 'lowpass';
		f.frequency.value = filterFreq;
		const g = this.ctx.createGain();
		g.gain.value = vol;
		src.connect(f).connect(g).connect(this.master);
		src.start(t0);
	}

	// Soft, rounded effects: sine and triangle waves only (no buzzy square or sawtooth), gentle pitches.
	click() { this.tone(520, 0.07, 'triangle', 0.2); }
	flake() { this.tone(1047, 0.12, 'sine', 0.26); this.tone(1319, 0.16, 'sine', 0.22, undefined, 0.06); }
	hit() { this.noise(0.25, 0.45, 450); this.tone(140, 0.22, 'triangle', 0.28, 70); }
	boost() { this.tone(300, 0.35, 'triangle', 0.28, 760); }
	jump() { this.tone(260, 0.22, 'triangle', 0.28, 520); }
	land() { this.noise(0.12, 0.3, 700); }
	shield() { this.tone(523, 0.14, 'sine', 0.28); this.tone(784, 0.2, 'sine', 0.26, undefined, 0.1); }
	shieldBreak() { this.noise(0.18, 0.35, 1500); this.tone(784, 0.22, 'triangle', 0.18, 300); }
	drop() { this.tone(500, 0.12, 'sine', 0.2, 250); }
	thud() { this.noise(0.14, 0.4, 450); this.tone(120, 0.14, 'sine', 0.35, 80); }
	perfect(streak: number) {
		const base = 523 * Math.pow(1.122, Math.min(streak, 8));
		this.tone(base, 0.14, 'sine', 0.28);
		this.tone(base * 1.5, 0.2, 'sine', 0.26, undefined, 0.08);
	}
	topple() { this.noise(0.6, 0.45, 380); this.tone(200, 0.6, 'triangle', 0.22, 60); }
	over() { [523, 440, 349, 262].forEach((f, i) => this.tone(f, 0.26, 'sine', 0.26, undefined, i * 0.15)); }
	splash() { this.noise(0.5, 0.4, 600); this.tone(300, 0.4, 'sine', 0.15, 80); }
	crack() { this.noise(0.12, 0.3, 1800); }
	warn() { this.tone(440, 0.12, 'triangle', 0.2); this.tone(349, 0.16, 'triangle', 0.2, undefined, 0.13); }
	whoosh() { this.noise(0.12, 0.16, 1500); }
	newBest() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'sine', 0.28, undefined, i * 0.1)); }
}
