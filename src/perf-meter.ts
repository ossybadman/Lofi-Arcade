/**
 * TEMPORARY frame meter, only on when the page URL has ?fps in it.
 * Shows frame rate and draw time in a corner and sends a summary to /api/perf every 10 seconds
 * of play, so a phone's smoothness can be read from the server logs. Remove with api/perf.ts.
 */

export const PERF_ON = typeof location !== 'undefined' && new URLSearchParams(location.search).has('fps');

const session = Math.random().toString(36).slice(2, 8);

/** A short, anonymous device label, for example "iPhone iOS 18.1 Safari". */
function deviceLabel() {
	const ua = navigator.userAgent;
	const ios = ua.match(/OS (\d+)_(\d+)/);
	const android = ua.match(/Android (\d+)/);
	const kind = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : android ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Other';
	const os = ios ? `iOS ${ios[1]}.${ios[2]}` : android ? `Android ${android[1]}` : '';
	const browser = /CriOS|Chrome/.test(ua) ? 'Chrome' : /FxiOS|Firefox/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'Other';
	return `${kind} ${os} ${browser}`.replace(/\s+/g, ' ').trim();
}

const pct = (sorted: number[], p: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0);

export class PerfMeter {
	private el: HTMLDivElement;
	private gaps: number[] = [];
	private draws: number[] = [];
	private last = 0;
	private game = '';
	private shownAt = 0;
	private sentAt = 0;

	constructor() {
		this.el = document.createElement('div');
		this.el.style.cssText =
			'position:fixed;left:8px;top:56px;z-index:50;pointer-events:none;font:600 12px/1.35 ui-monospace,Menlo,monospace;' +
			'color:#e8f2ff;background:rgba(4,10,22,.75);padding:6px 8px;border-radius:8px;white-space:pre';
		document.body.appendChild(this.el);
	}

	/** Call once per animation frame with the time spent updating and drawing the game. */
	frame(game: string, now: number, drawMs: number, playing: boolean) {
		if (!playing || game !== this.game) {
			if (game !== this.game) this.reset(game, now);
			this.last = now;
			return;
		}
		if (this.last) this.gaps.push(now - this.last);
		this.last = now;
		this.draws.push(drawMs);
		if (now - this.shownAt > 500) {
			this.shownAt = now;
			this.show();
		}
		if (now - this.sentAt > 10_000 && this.gaps.length > 60) {
			this.send();
			this.reset(game, now);
		}
	}

	remove() {
		this.el.remove();
	}

	private reset(game: string, now: number) {
		this.game = game;
		this.gaps = [];
		this.draws = [];
		this.sentAt = now;
		this.last = 0;
	}

	private stats() {
		const g = this.gaps.slice().sort((a, b) => a - b);
		const d = this.draws.slice().sort((a, b) => a - b);
		const total = this.gaps.reduce((a, b) => a + b, 0) || 1;
		const p50 = pct(g, 0.5);
		const canvas = document.querySelector('canvas');
		return {
			game: this.game,
			fps: (g.length * 1000) / total,
			p50,
			p95: pct(g, 0.95),
			p99: pct(g, 0.99),
			max: g[g.length - 1] ?? 0,
			// frames that took clearly longer than a normal one: each shows as a hitch
			slowPct: (100 * g.filter((x) => x > p50 * 1.5).length) / Math.max(1, g.length),
			frames: g.length,
			drawMs: d.reduce((a, b) => a + b, 0) / Math.max(1, d.length),
			drawP95: pct(d, 0.95),
			dpr: devicePixelRatio,
			w: innerWidth,
			h: innerHeight,
			cw: canvas?.width ?? 0,
			ch: canvas?.height ?? 0,
		};
	}

	private show() {
		const s = this.stats();
		this.el.textContent =
			`${s.game}  ${s.fps.toFixed(0)} fps\n` +
			`frame ${s.p50.toFixed(1)} / p95 ${s.p95.toFixed(1)} ms\n` +
			`hitches ${s.slowPct.toFixed(1)}%\n` +
			`draw ${s.drawMs.toFixed(1)} / p95 ${s.drawP95.toFixed(1)} ms`;
	}

	private send() {
		const body = JSON.stringify({ ...this.stats(), device: deviceLabel(), session });
		fetch('/api/perf', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
	}
}
