import { Music } from './music';

/** Sound effects volume. Kept below the music so effects never cover it. */
const SFX_LEVEL = 1.0;

/** Small synthesized sound effects and background music, so the game ships no audio files. */
export class Sfx {
	private ctx: AudioContext | null = null;
	private master: GainNode | null = null;
	private music: Music | null = null;
	private ducked = false;
	/** the player has tapped, so sounds may play */
	private open = false;
	/** Sound effects off. */
	muted = false;
	private _musicOn = true;

	constructor(muted = false, musicOn = true) {
		this.muted = muted;
		this._musicOn = musicOn;
		// stop the music while the page is hidden, and pick it up again on return
		document.addEventListener('visibilitychange', () => {
			if (!this.ctx || !this.open) return;
			if (document.hidden) void this.ctx.suspend();
			else void this.ctx.resume();
		});
	}

	get musicOn() {
		return this._musicOn;
	}

	set musicOn(on: boolean) {
		this._musicOn = on;
		if (on && this.open) this.music?.start();
		else this.music?.stop();
	}

	/** Build all that sounds need. That can take a tenth of a second, so it is done while the menu is open and not at the tap on Play. */
	prepare() {
		if (this.ctx) return;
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
		// effects sit a little under the music
		this.master = this.ctx.createGain();
		this.master.gain.value = SFX_LEVEL;
		this.master.connect(limiter);
		this.music = new Music(this.ctx, limiter);
		this.music.duck(this.ducked);
	}

	/** Must be called from a user gesture before sounds can play. Starts the music on first call. */
	unlock() {
		this.prepare();
		if (!this.ctx) return;
		this.open = true;
		if (this.ctx.state === 'suspended') void this.ctx.resume();
		if (this._musicOn) this.music?.start();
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
		g.gain.setValueAtTime(0.0001, t0);
		g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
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
		for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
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

	click() { this.tone(660, 0.06, 'square', 0.15); }
	flake() { this.tone(1320, 0.08, 'triangle', 0.3); this.tone(1760, 0.1, 'triangle', 0.25, undefined, 0.05); }
	hit() { this.noise(0.25, 0.6, 600); this.tone(140, 0.2, 'sawtooth', 0.25, 70); }
	boost() { this.tone(300, 0.35, 'sawtooth', 0.18, 900); }
	jump() { this.tone(260, 0.25, 'square', 0.15, 620); }
	land() { this.noise(0.12, 0.35, 900); }
	shield() { this.tone(520, 0.12, 'triangle', 0.3); this.tone(780, 0.18, 'triangle', 0.3, undefined, 0.1); }
	shieldBreak() { this.noise(0.18, 0.5, 2500); this.tone(900, 0.2, 'triangle', 0.2, 300); }
	drop() { this.tone(500, 0.12, 'sine', 0.2, 250); }
	thud() { this.noise(0.14, 0.45, 500); this.tone(120, 0.12, 'sine', 0.35, 80); }
	perfect(streak: number) {
		const base = 660 * Math.pow(1.122, Math.min(streak, 8));
		this.tone(base, 0.12, 'triangle', 0.3);
		this.tone(base * 1.5, 0.18, 'triangle', 0.3, undefined, 0.08);
	}
	topple() { this.noise(0.6, 0.6, 400); this.tone(200, 0.6, 'sawtooth', 0.2, 60); }
	over() { [523, 440, 349, 262].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.25, undefined, i * 0.14)); }
	splash() { this.noise(0.5, 0.5, 700); this.tone(300, 0.4, 'sine', 0.15, 80); }
	crack() { this.noise(0.12, 0.4, 3000); }
	warn() { this.tone(440, 0.09, 'square', 0.14); this.tone(330, 0.12, 'square', 0.14, undefined, 0.12); }
	whoosh() { this.noise(0.1, 0.18, 2500); }
	newBest() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.3, undefined, i * 0.1)); }
}
