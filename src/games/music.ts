/**
 * Generated lofi background music, synthesized live so the game ships no audio files.
 * All games share one playlist: the five tracks play in turn, starting from a random one.
 * Each track eases out over its last bars and the next one swells straight in, so changes are smooth.
 *
 * A track is 51 bars, about 2.4 to 3.2 minutes: 2 bar intro, the 16 bar form three times, 1 bar outro.
 * The 16 bar form:
 *   bars 0 to 3    A section
 *   bars 4 to 7    A section again, busier melody
 *   bars 8 to 11   B section, new chords, melody higher
 *   bars 12 to 13  breakdown: drums drop out
 *   bars 14 to 15  A section returns, leading back to the top
 * The second pass has a busier melody; the third opens with two lighter bars before the beat returns.
 *
 * Each track has its own instruments and groove so they sound clearly different:
 *   keys    rhodes: electric piano hits   pad: slow swelling chords
 *   drums   boombap, soft, halftime, brush, or none
 *   melody  lead: soft triangle notes   bells: glassy bell tones   arp: plucked chord arpeggio
 */

type Chord = { keys: number[]; bass: number };
type Track = {
	name: string;
	bpm: number;
	swing: number;
	keys: 'rhodes' | 'pad';
	drums: 'boombap' | 'soft' | 'halftime' | 'brush' | 'none';
	melody: 'lead' | 'bells' | 'arp';
	a: Chord[];
	b: Chord[];
};

const ch = (bass: number, ...keys: number[]): Chord => ({ bass, keys });

/** Songs (MIDI note numbers). */
export const TRACKS: Track[] = [
	// Snowfall. A: Fmaj7 Em7 Dm7 Cmaj7. B: Bbmaj7 Am7 Gm7 C7sus
	{
		name: 'Snowfall',
		bpm: 84,
		swing: 0.18,
		keys: 'rhodes',
		drums: 'boombap',
		melody: 'lead',
		a: [ch(41, 53, 57, 60, 64), ch(40, 52, 55, 59, 62), ch(38, 50, 53, 57, 60), ch(36, 52, 55, 59, 60)],
		b: [ch(34, 53, 57, 58, 62), ch(45, 55, 57, 60, 64), ch(43, 53, 55, 58, 62), ch(36, 53, 55, 58, 60)],
	},
	// Glacier Drift. D major, slow pads and bells. A: Dmaj9 Bm7 Gmaj7 A6. B: Em9 F#m7 Gmaj9 Asus4
	{
		name: 'Glacier Drift',
		bpm: 68,
		swing: 0.08,
		keys: 'pad',
		drums: 'soft',
		melody: 'bells',
		a: [ch(38, 54, 57, 61, 64), ch(35, 50, 54, 57, 59), ch(43, 54, 55, 59, 62), ch(45, 52, 54, 57, 61)],
		b: [ch(40, 50, 54, 55, 59), ch(42, 52, 54, 57, 61), ch(43, 54, 57, 59, 62), ch(45, 52, 57, 59, 64)],
	},
	// Northern Lights. E minor, electric piano under a plucked arpeggio, half time beat.
	// A: Em9 Cmaj7 G6 D/F#. B: Am9 Bm7 Cmaj9 Dsus
	{
		name: 'Northern Lights',
		bpm: 74,
		swing: 0.12,
		keys: 'rhodes',
		drums: 'halftime',
		melody: 'arp',
		a: [ch(40, 50, 54, 55, 59), ch(36, 52, 55, 59, 60), ch(43, 52, 55, 59, 62), ch(42, 50, 54, 57, 62)],
		b: [ch(45, 55, 59, 60, 64), ch(35, 50, 54, 57, 59), ch(36, 52, 55, 59, 62), ch(38, 50, 55, 57, 62)],
	},
	// Cabin Fire. E flat, jazzy electric piano with brushed drums and a heavy swing.
	// A: Ebmaj9 Cm9 Fm9 Bb13. B: Abmaj7 Gm7 Cm7 Bb7sus
	{
		name: 'Cabin Fire',
		bpm: 72,
		swing: 0.24,
		keys: 'rhodes',
		drums: 'brush',
		melody: 'lead',
		a: [ch(39, 50, 53, 55, 58), ch(36, 51, 55, 58, 62), ch(41, 51, 55, 56, 60), ch(34, 50, 55, 56, 60)],
		b: [ch(44, 51, 55, 56, 60), ch(43, 50, 53, 55, 58), ch(36, 51, 55, 58, 60), ch(34, 51, 53, 56, 58)],
	},
	// Quiet Pines. A major, almost no drums: warm pads and a slow plucked arpeggio.
	// A: Amaj9 F#m9 Dmaj9 E6. B: Bm9 C#m7 Dmaj7 Esus4
	{
		name: 'Quiet Pines',
		bpm: 64,
		swing: 0.04,
		keys: 'pad',
		drums: 'none',
		melody: 'arp',
		a: [ch(45, 56, 59, 61, 64), ch(42, 56, 57, 61, 64), ch(38, 54, 57, 61, 64), ch(40, 54, 56, 59, 61)],
		b: [ch(35, 54, 57, 61, 62), ch(37, 52, 56, 59, 61), ch(38, 54, 57, 61, 62), ch(40, 52, 57, 59, 64)],
	},
];

const FORM_BARS = 16;
const PASSES = 3;
const INTRO = 2;
const OUTRO = 1;
// how many bars the volume takes to ease down before the outro, and how low it goes
const EASE_BARS = 4;
const EASE_LOW = 0.4;
const SONG_BARS = INTRO + FORM_BARS * PASSES + OUTRO;

/** Drum hits per groove, as steps in a 16 step bar. */
const GROOVES = {
	boombap: { kick: [0, 7, 10], snare: [4, 12] },
	soft: { kick: [0, 8], snare: [12] },
	halftime: { kick: [0, 11], snare: [8] },
	brush: { kick: [0, 10], snare: [4, 12] },
	none: { kick: [], snare: [] },
} as const;
const FILL = new Set([12, 13, 14, 15]);

/** Music volume after the compressor, and the normal brightness of the mix. */
const LEVEL = 1.2;
const BRIGHT = 4500;

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
	private out: GainNode;
	private tone: BiquadFilterNode;
	/** Per track volume, for the ease in and ease out between tracks. */
	private bus: GainNode;
	private wow: GainNode;
	private noise: AudioBuffer;
	/** four seconds of a record's crackle, played in a loop */
	private worn: AudioBuffer;
	private crackle: AudioBufferSourceNode | null = null;
	private timer = 0;
	private track = Math.floor(Math.random() * TRACKS.length);
	private step = 0;
	private bar = 0;
	private nextTime = 0;
	private playing = false;

	constructor(private ctx: AudioContext, dest: AudioNode) {
		// music bus: everything goes through a warm low pass, then a volume
		this.out = ctx.createGain();
		this.out.gain.value = 0;
		this.tone = ctx.createBiquadFilter();
		this.tone.type = 'lowpass';
		this.tone.frequency.value = BRIGHT;
		// a gentle compressor evens the mix out, so it can be turned up without the loud hits clipping
		const comp = ctx.createDynamicsCompressor();
		comp.threshold.value = -30;
		comp.knee.value = 12;
		comp.ratio.value = 4;
		comp.attack.value = 0.01;
		comp.release.value = 0.25;
		this.tone.connect(comp).connect(this.out).connect(dest);
		this.bus = ctx.createGain();
		this.bus.connect(this.tone);

		// slow pitch wobble on the keys, like a worn tape
		const lfo = ctx.createOscillator();
		lfo.frequency.value = 0.35;
		this.wow = ctx.createGain();
		this.wow.gain.value = 7;
		lfo.connect(this.wow);
		lfo.start();

		const len = ctx.sampleRate;
		this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
		const d = this.noise.getChannelData(0);
		for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
		this.worn = this.makeCrackle();
	}

	/** Choose which track plays first (used for previews). Ignored while playing. */
	setTrack(i: number) {
		if (!this.playing) this.track = ((i % TRACKS.length) + TRACKS.length) % TRACKS.length;
	}

	start() {
		if (this.playing) return;
		this.playing = true;
		this.step = 0;
		this.bar = 0;
		this.nextTime = this.ctx.currentTime + 0.1;
		this.fade(1, 1.5);
		this.startCrackle();
		this.timer = window.setInterval(() => this.schedule(), 60);
		this.schedule();
	}

	stop() {
		if (!this.playing) return;
		this.playing = false;
		window.clearInterval(this.timer);
		this.fade(0, 0.3);
		const c = this.crackle;
		this.crackle = null;
		if (c) c.stop(this.ctx.currentTime + 0.35);
	}

	/** Quieter and muffled while paused or on the results screen. */
	duck(on: boolean) {
		const t = this.ctx.currentTime;
		this.tone.frequency.cancelScheduledValues(t);
		this.tone.frequency.setTargetAtTime(on ? 700 : BRIGHT, t, 0.25);
		if (this.playing) this.fade(on ? 0.6 : 1, 0.5);
	}

	private fade(to: number, secs: number) {
		const g = this.out.gain;
		const t = this.ctx.currentTime;
		g.cancelScheduledValues(t);
		g.setValueAtTime(g.value, t);
		g.linearRampToValueAtTime(to * LEVEL, t + secs);
	}

	private schedule() {
		const now = this.ctx.currentTime;
		// after a stall (background tab), pick up from now instead of firing a burst of old notes
		if (this.nextTime < now - 0.2) this.nextTime = now + 0.05;
		while (this.nextTime < now + 0.25) {
			this.playStep(this.step, this.nextTime);
			const tr = TRACKS[this.track];
			const sixteenth = 60 / tr.bpm / 4;
			// swing: long, short pairs of sixteenths
			this.nextTime += sixteenth * (this.step % 2 === 0 ? 1 + tr.swing : 1 - tr.swing);
			this.step = (this.step + 1) % 16;
			if (this.step === 0) {
				this.bar++;
				// end of a track: on to the next one in the playlist
				if (this.bar >= SONG_BARS) {
					this.bar = 0;
					this.track = (this.track + 1) % TRACKS.length;
				}
			}
		}
	}

	private playStep(s: number, t: number) {
		const tr = TRACKS[this.track];
		const beat = 60 / tr.bpm;
		const barLen = beat * 4;

		// Handover between tracks, with no silent gap:
		//   the last 4 bars of the form ease down to EASE_LOW while the beat keeps playing,
		//   the outro bar holds a soft chord while the volume runs out,
		//   the next track's intro swells straight in from EASE_LOW back to full.
		const g = this.bus.gain;
		if (s === 0 && this.bar === SONG_BARS - OUTRO - EASE_BARS) {
			g.cancelScheduledValues(t);
			g.setValueAtTime(1, t);
			g.linearRampToValueAtTime(EASE_LOW, t + barLen * EASE_BARS);
		}
		if (this.bar < INTRO || this.bar >= SONG_BARS - OUTRO) {
			if (s !== 0) return;
			const intro = this.bar < INTRO;
			if (intro && this.bar === 0) {
				g.cancelScheduledValues(t);
				g.setValueAtTime(EASE_LOW, t);
				g.linearRampToValueAtTime(1, t + barLen * INTRO);
			}
			if (!intro) {
				g.cancelScheduledValues(t);
				g.setValueAtTime(EASE_LOW, t);
				g.linearRampToValueAtTime(0.0001, t + barLen * OUTRO);
			}
			// the intro walks in on the last two A chords; the outro rests on the first one
			const chord = intro ? tr.a[2 + this.bar] : tr.a[0];
			const len = barLen * (intro ? 1.1 : OUTRO + 0.1);
			this.pad(chord.keys, t, len, 0.045);
			if (tr.keys === 'rhodes') this.keys(chord.keys, t, len, 0.05);
			this.bass(chord.bass, t, len * 0.9, 0.18, 0.06);
			return;
		}

		const pass = Math.floor((this.bar - INTRO) / FORM_BARS);
		const bar = (this.bar - INTRO) % FORM_BARS;
		const inB = bar >= 8 && bar < 12;
		// the third pass opens with two lighter bars before the beat comes back
		const breakdown = bar === 12 || bar === 13 || (pass === 2 && bar < 2);
		const fill = bar === FORM_BARS - 1;
		const busy = pass === 1 ? 1.35 : 1;
		const chord = (inB ? tr.b : tr.a)[bar % 4];
		const pick = () => chord.keys[Math.floor(Math.random() * chord.keys.length)];

		// chords
		if (tr.keys === 'pad') {
			if (s === 0) this.pad(chord.keys, t, beat * 4.3, breakdown ? 0.05 : 0.04);
		} else {
			// the slow, sparse brush groove needs chords that ring through the bar, or the end of each bar goes quiet
			const ring = tr.drums === 'brush';
			if (s === 0) this.keys(chord.keys, t, beat * (breakdown || ring ? 3.8 : 2.6), breakdown ? 0.08 : 0.07);
			if (s === 10 && (ring || bar % 2 === 1)) this.keys(chord.keys, t, beat * (ring ? 2 : 1.2), 0.045);
		}

		// bass: a long held root under pads, a moving line under the electric piano
		if (tr.keys === 'pad') {
			if (s === 0) this.bass(chord.bass, t, beat * 3.6, 0.18, 0.08);
		} else {
			if (s === 0) this.bass(chord.bass, t, beat * 1.6);
			if (s === 8 && !breakdown) this.bass(chord.bass + (bar % 2 ? 7 : 0), t, beat * 1.2);
		}

		// drums
		const groove = GROOVES[tr.drums];
		if (tr.drums === 'none') {
			// only a soft shaker in the busier sections, and a heartbeat kick in B
			if ((bar >= 4 && bar < 12) || bar >= 14) if (s % 2 === 0) this.shaker(t, s % 4 === 2 ? 0.025 : 0.014);
			if (inB && s === 0) this.kick(t, 0.22);
		} else if (breakdown) {
			if (s % 4 === 2) this.hat(t, 0.03);
		} else {
			const kicks: readonly number[] = groove.kick;
			const snares: readonly number[] = groove.snare;
			const kickVol = tr.drums === 'boombap' ? 0.42 : 0.3;
			if (kicks.includes(s) && !(fill && s >= 10)) this.kick(t, kickVol);
			if (tr.drums === 'boombap' && fill && FILL.has(s)) this.snare(t, 0.08 + (s - 12) * 0.025);
			else if (snares.includes(s)) {
				if (tr.drums === 'brush') this.brush(t);
				else if (tr.drums === 'soft') this.rim(t);
				else this.snare(t, tr.drums === 'halftime' ? 0.11 : 0.14);
			}
			if (tr.drums === 'brush') {
				if (s % 4 === 2) this.hat(t, 0.03);
			} else if (tr.drums === 'soft') {
				if (s % 2 === 0) this.shaker(t, s % 4 === 2 ? 0.03 : 0.016);
			} else if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.05 : 0.03);
			if (tr.drums === 'halftime' && s % 2 === 1) this.hat(t, 0.012);
		}

		// melody
		if (tr.melody === 'arp') {
			// chord notes rising and falling on eighth notes, quieter in the breakdown
			if (s % 2 === 0) {
				// the second pass turns the pattern around
				const order = pass === 1 ? [3, 2, 1, 0, 1, 2, 1, 0] : [0, 1, 2, 3, 2, 1, 2, 3];
				const notes = [...chord.keys].sort((x, y) => x - y);
				const n = notes[order[(s / 2) % order.length] % notes.length] + (inB ? 24 : 12);
				this.pluck(n, t, beat * 1.4, breakdown ? 0.022 : 0.032);
			}
		} else if (tr.melody === 'bells') {
			const chance = busy * (bar >= 4 && bar < 8 ? 0.2 : inB ? 0.18 : breakdown ? 0.1 : 0.13);
			if (s % 2 === 0 && Math.random() < chance) this.bell(pick() + (inB ? 24 : 12), t, beat * 2.5);
		} else {
			// sparse melody on eighth notes; busier in the second A, higher in B
			const chance = busy * (bar >= 4 && bar < 8 ? 0.32 : inB ? 0.26 : breakdown ? 0.12 : 0.2);
			if (s % 2 === 0 && s !== 0 && Math.random() < chance) {
				const up = inB ? (Math.random() < 0.5 ? 24 : 12) : Math.random() < 0.6 ? 12 : 24;
				this.lead(pick() + up, t, beat * 0.9);
			}
		}
	}

	/** Slow swelling chord: detuned triangles that fade in and out, no hard attack. */
	private pad(notes: number[], t: number, dur: number, vol: number) {
		const f = this.ctx.createBiquadFilter();
		f.type = 'lowpass';
		f.frequency.value = 1300;
		const g = this.ctx.createGain();
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35);
		g.gain.setValueAtTime(vol, t + dur * 0.6);
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		f.connect(g).connect(this.bus);
		for (const m of notes) {
			for (const cents of [-7, 7]) {
				const o = this.ctx.createOscillator();
				o.type = 'triangle';
				o.frequency.value = hz(m);
				o.detune.value = cents;
				o.connect(f);
				o.start(t);
				o.stop(t + dur + 0.05);
			}
		}
	}

	/** Soft plucked note, like a muted guitar or kalimba. */
	private pluck(m: number, t: number, dur: number, vol: number) {
		const o = this.ctx.createOscillator();
		o.type = 'triangle';
		o.frequency.value = hz(m);
		const f = this.ctx.createBiquadFilter();
		f.type = 'lowpass';
		f.frequency.setValueAtTime(3000, t);
		f.frequency.exponentialRampToValueAtTime(500, t + dur * 0.6);
		const g = this.env(t, vol, dur, 0.004);
		o.connect(f).connect(g).connect(this.bus);
		o.start(t);
		o.stop(t + dur + 0.05);
	}

	/** Glassy bell: a sine with a quiet, faster fading overtone. */
	private bell(m: number, t: number, dur: number) {
		for (const [mult, vol, len] of [
			[1, 0.035, 1],
			[3, 0.012, 0.4],
			[4.2, 0.006, 0.25],
		] as const) {
			const o = this.ctx.createOscillator();
			o.type = 'sine';
			o.frequency.value = hz(m) * mult;
			const g = this.env(t, vol, dur * len, 0.005);
			o.connect(g).connect(this.bus);
			o.start(t);
			o.stop(t + dur * len + 0.05);
		}
	}

	/** Brushed snare: a long, soft sweep of noise. */
	private brush(t: number) {
		this.noiseHit(t, 0.32, 0.07, 'bandpass', 2600, 0.04);
	}

	/** Rim click: a short wooden tick. */
	private rim(t: number) {
		this.noiseHit(t, 0.05, 0.08, 'bandpass', 3400);
		const o = this.ctx.createOscillator();
		o.type = 'sine';
		o.frequency.value = 820;
		const g = this.env(t, 0.04, 0.05, 0.002);
		o.connect(g).connect(this.bus);
		o.start(t);
		o.stop(t + 0.08);
	}

	/** Shaker: a soft, slightly longer hiss than a hat. */
	private shaker(t: number, vol: number) {
		this.noiseHit(t, 0.08, vol, 'highpass', 5000, 0.02);
	}

	private env(t: number, peak: number, dur: number, attack = 0.01) {
		const g = this.ctx.createGain();
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(peak, t + attack);
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		return g;
	}

	private keys(notes: number[], t: number, dur: number, vol: number) {
		const f = this.ctx.createBiquadFilter();
		f.type = 'lowpass';
		f.frequency.setValueAtTime(2200, t);
		f.frequency.exponentialRampToValueAtTime(900, t + dur);
		const g = this.env(t, vol, dur, 0.02);
		f.connect(g).connect(this.bus);
		notes.forEach((m, i) => {
			const at = t + i * 0.012; // a slight roll, like fingers landing
			for (const [type, mult, level] of [
				['sine', 1, 1],
				['triangle', 2, 0.25],
			] as const) {
				const o = this.ctx.createOscillator();
				o.type = type;
				o.frequency.value = hz(m) * mult;
				this.wow.connect(o.detune);
				o.onended = () => this.wow.disconnect(o.detune);
				const lv = this.ctx.createGain();
				lv.gain.value = level;
				o.connect(lv).connect(f);
				o.start(at);
				o.stop(t + dur + 0.05);
			}
		});
	}

	private bass(m: number, t: number, dur: number, vol = 0.22, attack = 0.015) {
		const o = this.ctx.createOscillator();
		o.type = 'sine';
		o.frequency.value = hz(m);
		const g = this.env(t, vol, dur, attack);
		o.connect(g).connect(this.bus);
		o.start(t);
		o.stop(t + dur + 0.05);
		// a soft upper layer an octave up, so the bass line still comes through small phone speakers
		const up = this.ctx.createOscillator();
		up.type = 'triangle';
		up.frequency.value = hz(m + 12);
		const ug = this.env(t, vol * 0.3, dur * 0.8, attack);
		up.connect(ug).connect(this.bus);
		up.start(t);
		up.stop(t + dur + 0.05);
	}

	private lead(m: number, t: number, dur: number) {
		const o = this.ctx.createOscillator();
		o.type = 'triangle';
		o.frequency.value = hz(m);
		this.wow.connect(o.detune);
		o.onended = () => this.wow.disconnect(o.detune);
		const f = this.ctx.createBiquadFilter();
		f.type = 'lowpass';
		f.frequency.value = 1800;
		const g = this.env(t, 0.035, dur, 0.03);
		o.connect(f).connect(g).connect(this.bus);
		o.start(t);
		o.stop(t + dur + 0.05);
	}

	private kick(t: number, vol = 0.42) {
		const o = this.ctx.createOscillator();
		o.type = 'sine';
		o.frequency.setValueAtTime(110, t);
		o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
		const g = this.env(t, vol, 0.28, 0.004);
		o.connect(g).connect(this.bus);
		o.start(t);
		o.stop(t + 0.32);
	}

	private noiseHit(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, attack = 0.003) {
		const src = this.ctx.createBufferSource();
		src.buffer = this.noise;
		const f = this.ctx.createBiquadFilter();
		f.type = type;
		f.frequency.value = freq;
		const g = this.env(t, vol, dur, attack);
		src.connect(f).connect(g).connect(this.bus);
		src.start(t, Math.random() * 0.8, dur + 0.05);
	}

	private snare(t: number, vol = 0.14) {
		this.noiseHit(t, 0.2, vol, 'bandpass', 1600);
		const o = this.ctx.createOscillator();
		o.type = 'triangle';
		o.frequency.value = 185;
		const g = this.env(t, 0.06, 0.1, 0.003);
		o.connect(g).connect(this.bus);
		o.start(t);
		o.stop(t + 0.14);
	}

	private hat(t: number, vol: number) {
		this.noiseHit(t, 0.045, vol, 'highpass', 7000);
	}

	/** A looping bed of soft hiss and random pops, like a record. */
	private makeCrackle() {
		const sr = this.ctx.sampleRate;
		const len = sr * 4;
		const buf = this.ctx.createBuffer(1, len, sr);
		const d = buf.getChannelData(0);
		for (let i = 0; i < len; i++) {
			d[i] = (Math.random() * 2 - 1) * 0.012;
			if (Math.random() < 6 / sr) {
				const amp = 0.25 + Math.random() * 0.35;
				for (let k = 0; k < 24 && i + k < len; k++) d[i + k] += (Math.random() * 2 - 1) * amp * (1 - k / 24);
			}
		}
		return buf;
	}

	private startCrackle() {
		const src = this.ctx.createBufferSource();
		src.buffer = this.worn;
		src.loop = true;
		const f = this.ctx.createBiquadFilter();
		f.type = 'bandpass';
		f.frequency.value = 2500;
		f.Q.value = 0.6;
		const g = this.ctx.createGain();
		g.gain.value = 0.35 / LEVEL; // same crackle level as before the music was turned up
		src.connect(f).connect(g).connect(this.out);
		src.start();
		this.crackle = src;
	}
}
