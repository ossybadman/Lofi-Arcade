import { useCurrentAccount, useCurrentWallet } from '@mysten/dapp-kit-react';
import { isEnokiWallet } from '@mysten/enoki';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ON_CHAIN, explorerTx } from '../config';
import { Sfx } from '../games/audio';
import { preloadArt } from '../games/draw';
import { BlizzardGlide } from '../games/glide';
import { IcebergHop } from '../games/hop';
import { AvalancheRun } from '../games/runner';
import { SlipperySlope } from '../games/slide';
import { SnowballStack } from '../games/stack';
import { GAME_IDS, GAME_NAMES, H, W, type Game, type GameId, type RunResult } from '../games/types';
import { finishRun, requestSnapshot, startRun, type SignedTicket } from '../lib/api';
import { submitScore, type SubmitOutcome } from '../lib/chain';
import { fetchArcade, fetchSnapshot } from '../lib/leaderboard';

export type Phase = 'menu' | 'playing' | 'paused' | 'over';

/** Camera zoom for both games: 0.85 draws the world 15% smaller than a tight fit. */
const ZOOM = 0.85;

/** Menu copy. Same shape for every game: one short goal line, one short controls line (touch wording on phones). */
const INTRO: Record<GameId, { text: string; controls: string; touch: string }> = {
	runner: { text: 'Outrun the avalanche.', controls: 'Steer with ← → or drag', touch: 'Drag to steer' },
	hop: { text: 'Hop across the floes before the ice cracks.', controls: 'Hold to charge, release to jump', touch: 'Hold to charge, release to jump' },
	glide: { text: 'Fly your kite through the ice cave.', controls: 'Hold to climb, release to dive', touch: 'Hold to climb, release to dive' },
	stack: { text: 'Build the tallest snowball tower.', controls: 'Tap or press Space to drop', touch: 'Tap to drop' },
	slide: { text: 'Grab every coin, then slide into the cave.', controls: 'Swipe or use the arrow keys', touch: 'Swipe to slide' },
};
const TOUCH = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

const TIER_NAMES = ['Bronze', 'Silver', 'Gold'];
const GAME_SLUGS = ['runner', 'stack', 'hop', 'slide', 'glide'];

function readBest(id: GameId) {
	try {
		return Number(localStorage.getItem(`lofi-best-${id}`)) || 0;
	} catch {
		return 0;
	}
}
function writeBest(id: GameId, v: number) {
	try {
		localStorage.setItem(`lofi-best-${id}`, String(v));
	} catch {
		/* storage unavailable */
	}
}
function readMuted() {
	try {
		return localStorage.getItem('lofi-muted') === '1';
	} catch {
		return false;
	}
}
/** Music is on unless turned off. Players who had muted sound before music existed start with it off too. */
function readMusicOn() {
	try {
		const v = localStorage.getItem('lofi-music');
		return v === null ? localStorage.getItem('lofi-muted') !== '1' : v === '1';
	} catch {
		return true;
	}
}
function store(key: string, value: string) {
	try {
		localStorage.setItem(key, value);
	} catch {
		/* storage unavailable */
	}
}

type SaveState =
	| { kind: 'idle' }
	| { kind: 'saving'; step: string }
	| { kind: 'saved'; outcome: SubmitOutcome }
	| { kind: 'error'; message: string };

interface Props {
	gameId: GameId;
	onPick: (g: GameId) => void;
	onPhaseChange: (p: Phase) => void;
	onRequestConnect: () => void;
	onScoreSaved: () => void;
}

export function GameStage({ gameId, onPick, onPhaseChange, onRequestConnect, onScoreSaved }: Props) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	/** Logical view size: the window scaled so it is at least W by H. */
	const viewRef = useRef({ w: W, h: H });
	const account = useCurrentAccount();
	const wallet = useCurrentWallet();
	const isZkLogin = !!wallet && isEnokiWallet(wallet);

	// The device only knows runs played in this browser, and a home screen app keeps its own storage.
	// Signed in players also get the best saved on Sui, so it follows them. Shares the leaderboard's cache.
	const signedIn = ON_CHAIN && !!account;
	const arcade = useQuery({ queryKey: ['arcade'], queryFn: fetchArcade, enabled: signedIn });
	const blobId = arcade.data?.blobId ?? '';
	const snapshot = useQuery({
		queryKey: ['snapshot', blobId],
		queryFn: () => fetchSnapshot(blobId),
		enabled: signedIn && !!blobId,
		staleTime: Infinity,
	});
	const savedBest = (account && snapshot.data?.games[gameId]?.bests[account.address]?.score) || 0;

	const [phase, setPhase] = useState<Phase>('menu');
	const [result, setResult] = useState<RunResult | null>(null);
	const [deviceBest, setDeviceBest] = useState(() => readBest(gameId));
	const best = Math.max(deviceBest, savedBest);
	const [isNewBest, setIsNewBest] = useState(false);
	const [muted, setMuted] = useState(readMuted);
	const [musicOn, setMusicOn] = useState(readMusicOn);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [save, setSave] = useState<SaveState>({ kind: 'idle' });
	const [runPlayer, setRunPlayer] = useState<string | null>(null);

	const sfxRef = useRef<Sfx>(null!);
	if (!sfxRef.current) sfxRef.current = new Sfx(readMuted(), readMusicOn());
	const phaseRef = useRef<Phase>('menu');
	const tokenRef = useRef<Promise<string | null> | null>(null);
	const gamesRef = useRef<Record<GameId, Game> | null>(null);

	const setPhaseBoth = (p: Phase) => {
		phaseRef.current = p;
		setPhase(p);
	};

	const onOver = useCallback(
		(r: RunResult) => {
			setResult(r);
			setSave({ kind: 'idle' });
			const prev = readBest(r.game);
			if (r.score > prev) {
				writeBest(r.game, r.score);
				setDeviceBest(r.score);
			}
			const nb = r.score > Math.max(prev, savedBest);
			setIsNewBest(nb);
			if (nb) sfxRef.current.newBest();
			else sfxRef.current.over();
			setPhaseBoth('over');
		},
		[savedBest],
	);
	const onOverRef = useRef(onOver);
	onOverRef.current = onOver;

	if (!gamesRef.current) {
		const host = { sfx: sfxRef.current, onOver: (r: RunResult) => onOverRef.current(r) };
		gamesRef.current = {
			runner: new AvalancheRun(host),
			stack: new SnowballStack(host),
			hop: new IcebergHop(host),
			slide: new SlipperySlope(host),
			glide: new BlizzardGlide(host),
		};
	}
	const game = gamesRef.current[gameId];

	// fit the canvas to the window; the games draw into a logical view of at least W by H
	useEffect(() => {
		const canvas = canvasRef.current!;
		const ctx = canvas.getContext('2d')!;
		const fit = () => {
			const cw = Math.max(1, canvas.clientWidth);
			const ch = Math.max(1, canvas.clientHeight);
			// ZOOM below 1 draws everything a little smaller and shows more of the world around it
			const scale = Math.min(cw / W, ch / H) * ZOOM;
			// phones have dense screens but weak GPUs: 1.5x pixels look just as sharp in motion and cost about half of 2x
			const dpr = Math.min(TOUCH ? 1.5 : 2, window.devicePixelRatio || 1);
			canvas.width = Math.round(cw * dpr);
			canvas.height = Math.round(ch * dpr);
			ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
			viewRef.current = { w: cw / scale, h: ch / scale };
			for (const g of Object.values(gamesRef.current!)) g.resize(cw / scale, ch / scale);
		};
		fit();
		const ro = new ResizeObserver(fit);
		ro.observe(canvas);
		// iOS shows its glass magnifier on a long press (Glide and Hop are hold games) and zooms on double tap.
		// Cancelling the raw touch events stops both; pointer events still fire, so the games still get input.
		const block = (e: Event) => e.preventDefault();
		const opts = { passive: false } as const;
		canvas.addEventListener('touchstart', block, opts);
		canvas.addEventListener('touchmove', block, opts);
		canvas.addEventListener('touchend', block, opts);
		canvas.addEventListener('contextmenu', block);
		return () => {
			ro.disconnect();
			canvas.removeEventListener('touchstart', block);
			canvas.removeEventListener('touchmove', block);
			canvas.removeEventListener('touchend', block);
			canvas.removeEventListener('contextmenu', block);
		};
	}, []);

	useEffect(() => onPhaseChange(phase), [phase, onPhaseChange]);

	// music: one song for every game, muffled while paused or on the results screen
	useEffect(() => sfxRef.current.duck(phase === 'paused' || phase === 'over'), [phase]);
	// browsers only allow audio after a tap or key press, so start the music on the first one anywhere
	useEffect(() => {
		const go = () => {
			sfxRef.current.unlock();
			window.removeEventListener('pointerdown', go);
			window.removeEventListener('keydown', go);
		};
		window.addEventListener('pointerdown', go);
		window.addEventListener('keydown', go);
		return () => {
			window.removeEventListener('pointerdown', go);
			window.removeEventListener('keydown', go);
		};
	}, []);

	// switching games resets to the menu
	useEffect(() => {
		for (const g of Object.values(gamesRef.current!)) {
			g.state = 'idle';
			g.reset();
		}
		setPhaseBoth('menu');
		setResult(null);
		setDeviceBest(readBest(gameId));
		tokenRef.current = null;
	}, [gameId]);

	const begin = useCallback(() => {
		sfxRef.current.unlock();
		sfxRef.current.click();
		const g = gamesRef.current![gameId];
		g.start();
		setResult(null);
		setSave({ kind: 'idle' });
		setPhaseBoth('playing');
		const player = account?.address ?? null;
		setRunPlayer(player);
		tokenRef.current =
			ON_CHAIN && player
				? startRun(gameId, player)
						.then((r) => r.token)
						.catch(() => null)
				: null;
		canvasRef.current?.focus({ preventScroll: true });
	}, [account?.address, gameId]);

	const pause = useCallback(() => {
		const g = gamesRef.current![gameId];
		if (phaseRef.current !== 'playing' || g.state !== 'play') return;
		g.state = 'paused';
		g.releaseInput();
		setPhaseBoth('paused');
	}, [gameId]);

	const resume = useCallback(() => {
		const g = gamesRef.current![gameId];
		if (phaseRef.current !== 'paused') return;
		g.state = 'play';
		setPhaseBoth('playing');
		canvasRef.current?.focus({ preventScroll: true });
	}, [gameId]);

	/** Leave a paused run (not scored) or the game over screen and go back to the game menu. */
	const quit = useCallback(() => {
		const g = gamesRef.current![gameId];
		if (phaseRef.current !== 'paused' && phaseRef.current !== 'over') return;
		g.state = 'idle';
		g.reset();
		tokenRef.current = null;
		setResult(null);
		setPhaseBoth('menu');
	}, [gameId]);

	// main loop
	useEffect(() => {
		const ctx = canvasRef.current!.getContext('2d')!;
		preloadArt();
		let raf = 0;
		let last = performance.now();
		let avg = 1 / 60;
		const frame = (now: number) => {
			// Phone frame times jitter by a millisecond or two, which shows as stutter. Steady frames use a
			// running average; a genuinely slow frame keeps its real length, so the game keeps real speed.
			// A long stall (background tab, big hitch) is capped so nothing jumps far.
			const raw = Math.min(0.05, (now - last) / 1000);
			last = now;
			avg += (raw - avg) * 0.1;
			const dt = Math.abs(raw - avg) < avg * 0.3 ? avg : raw;
			const g = gamesRef.current![gameId];
			// split into equal steps of at most about 1/60 s, never a tiny leftover step
			const n = Math.max(1, Math.round(dt * 60));
			for (let i = 0; i < n && (g.state === 'play' || g.state === 'ending'); i++) g.update(dt / n);
			g.draw(ctx, now / 1000, g.state === 'paused' ? 0 : dt);
			raf = requestAnimationFrame(frame);
		};
		raf = requestAnimationFrame(frame);
		return () => cancelAnimationFrame(raf);
	}, [gameId]);

	// keyboard
	useEffect(() => {
		const down = (e: KeyboardEvent) => {
			const target = e.target as HTMLElement | null;
			if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
			// an open dialog has its own buttons; leave the keyboard to it
			if (document.querySelector('dialog[open]')) return;
			const p = phaseRef.current;
			// Space always drives the game, even when a button such as Pause or Sound has focus:
			// start from the menu, play again after a run, and toggle pause during a run.
			// Snowball Stack uses Space to drop, so there it drops instead of pausing.
			if (e.key === ' ') {
				e.preventDefault();
				if (e.repeat) return;
				if (p === 'menu' || p === 'over') begin();
				else if (p === 'paused') resume();
				else if (!gamesRef.current![gameId].keyDown(e.key)) pause();
				return;
			}
			if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
				if (p === 'playing') pause();
				else if (p === 'paused') resume();
				return;
			}
			if ((p === 'paused' || p === 'over') && (e.key === 'q' || e.key === 'Q')) {
				quit();
				return;
			}
			// R starts the run over from the pause or game over screen (in play, games may use R themselves)
			if ((p === 'paused' || p === 'over') && (e.key === 'r' || e.key === 'R')) {
				if (!e.repeat) begin();
				return;
			}
			if (p === 'menu' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
				e.preventDefault();
				const i = GAME_IDS.indexOf(gameId);
				onPick(GAME_IDS[(i + (e.key === 'ArrowRight' ? 1 : GAME_IDS.length - 1)) % GAME_IDS.length]);
				return;
			}
			if (p === 'menu' || p === 'over') {
				if (e.key === 'Enter' && target?.tagName !== 'BUTTON' && target?.tagName !== 'A') {
					e.preventDefault();
					begin();
				}
				return;
			}
			if (p === 'playing' && gamesRef.current![gameId].keyDown(e.key)) e.preventDefault();
		};
		const up = (e: KeyboardEvent) => gamesRef.current![gameId].keyUp(e.key);
		// losing focus (clicking another window) only lets go of held keys; the run pauses only when the tab is hidden
		const blur = () => gamesRef.current![gameId].releaseInput();
		const vis = () => document.hidden && pause();
		window.addEventListener('keydown', down);
		window.addEventListener('keyup', up);
		window.addEventListener('blur', blur);
		document.addEventListener('visibilitychange', vis);
		return () => {
			window.removeEventListener('keydown', down);
			window.removeEventListener('keyup', up);
			window.removeEventListener('blur', blur);
			document.removeEventListener('visibilitychange', vis);
		};
	}, [begin, pause, resume, quit, gameId, onPick]);

	const toLocal = (e: React.PointerEvent) => {
		const r = canvasRef.current!.getBoundingClientRect();
		const v = viewRef.current;
		return { x: ((e.clientX - r.left) / r.width) * v.w, y: ((e.clientY - r.top) / r.height) * v.h };
	};
	const step = (dir: 1 | -1) => {
		const i = GAME_IDS.indexOf(gameId);
		onPick(GAME_IDS[(i + dir + GAME_IDS.length) % GAME_IDS.length]);
	};

	const saveScore = useCallback(async () => {
		if (!result || !account) return;
		const tokenPromise = tokenRef.current;
		const token = tokenPromise ? await tokenPromise : null;
		if (!token) {
			setSave({ kind: 'error', message: 'This run was not registered with the server.' });
			return;
		}
		// saving is handled for the player: retry quietly a few times and never show a failure
		setSave({ kind: 'saving', step: '' });
		let ticket: SignedTicket | null = null;
		for (let attempt = 0; attempt < 4; attempt++) {
			try {
				if (!ticket) ticket = (await finishRun(token, result.score)).ticket;
				const outcome = await submitScore(account.address, ticket);
				setSave({ kind: 'saved', outcome });
				tokenRef.current = null;
				void requestSnapshot().then(() => onScoreSaved());
				onScoreSaved();
				return;
			} catch (e) {
				console.error('Score save failed, attempt', attempt + 1, e);
				await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
			}
		}
		setSave({ kind: 'error', message: 'Score save failed.' });
	}, [account, onScoreSaved, result]);

	// players sign in with Google (zkLogin), which needs no wallet popup, so every run saves automatically
	useEffect(() => {
		if (phase === 'over' && result && isZkLogin && ON_CHAIN && runPlayer === account?.address && save.kind === 'idle' && result.score > 0) {
			void saveScore();
		}
	}, [phase, result, isZkLogin, runPlayer, account?.address, save.kind, saveScore]);

	const toggleSound = () => {
		const m = !muted;
		setMuted(m);
		sfxRef.current.muted = m;
		store('lofi-muted', m ? '1' : '0');
	};
	const toggleMusic = () => {
		const on = !musicOn;
		setMusicOn(on);
		sfxRef.current.unlock();
		sfxRef.current.musicOn = on;
		store('lofi-music', on ? '1' : '0');
	};

	// opening settings mid run pauses the game; a click outside or Escape closes the panel
	const openSettings = () => {
		if (!settingsOpen) pause();
		setSettingsOpen((o) => !o);
	};
	const settingsRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!settingsOpen) return;
		const away = (e: PointerEvent) => {
			if (!settingsRef.current?.contains(e.target as Node)) setSettingsOpen(false);
		};
		const esc = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				e.stopPropagation();
				setSettingsOpen(false);
			}
		};
		window.addEventListener('pointerdown', away);
		window.addEventListener('keydown', esc, true);
		return () => {
			window.removeEventListener('pointerdown', away);
			window.removeEventListener('keydown', esc, true);
		};
	}, [settingsOpen]);

	const intro = INTRO[gameId];

	return (
		<div className="stage-wrap">
			<div className="stage">
				<canvas
					ref={canvasRef}
					tabIndex={0}
					aria-label={`${GAME_NAMES[gameId]} game`}
					onPointerDown={(e) => {
						if (phaseRef.current !== 'playing') return;
						e.preventDefault();
						sfxRef.current.unlock();
						const p = toLocal(e);
						game.pointerDown(p.x, p.y);
						try {
							canvasRef.current?.setPointerCapture(e.pointerId);
						} catch {
							/* ignore */
						}
					}}
					onPointerMove={(e) => {
						if (phaseRef.current !== 'playing') return;
						const p = toLocal(e);
						game.pointerMove(p.x, p.y);
					}}
					onPointerUp={(e) => {
						const p = toLocal(e);
						game.pointerUp(p.x, p.y);
					}}
					onPointerCancel={() => game.pointerUp()}
				/>

				<div className="stage-tools">
					{phase === 'playing' && (
						<button className="icon-btn" onClick={pause} aria-label="Pause">
							❚❚
						</button>
					)}
					<div className="settings" ref={settingsRef}>
						<button
							className="icon-btn gear"
							onClick={openSettings}
							aria-label="Settings"
							aria-expanded={settingsOpen}
							aria-controls="settings-panel"
						>
							<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
								<path
									fill="currentColor"
									d="M19.14 12.94a7.07 7.07 0 0 0 .06-.94 7.07 7.07 0 0 0-.06-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96a7.03 7.03 0 0 0-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54a7.36 7.36 0 0 0-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.71 8.87a.48.48 0 0 0 .12.61l2.03 1.58a7.4 7.4 0 0 0 0 1.88l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.04.7 1.62.94l.36 2.54c.05.24.25.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54a7.36 7.36 0 0 0 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.49.49 0 0 0-.12-.61l-2.03-1.58ZM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2Z"
								/>
							</svg>
						</button>
						{settingsOpen && (
							<div className="settings-panel" id="settings-panel" role="group" aria-label="Settings">
								<button className="toggle-row" role="switch" aria-checked={!muted} onClick={toggleSound}>
									<span>Sound</span>
									<span className="switch" />
								</button>
								<button className="toggle-row" role="switch" aria-checked={musicOn} onClick={toggleMusic}>
									<span>Music</span>
									<span className="switch" />
								</button>
							</div>
						)}
					</div>
				</div>

				{phase === 'menu' && (
					<div className="overlay menu">
						<div className="menu-card">
							<div className="picker">
								<button className="arrow" onClick={() => step(-1)} aria-label="Previous game">
									‹
								</button>
								<h2>{GAME_NAMES[gameId]}</h2>
								<button className="arrow" onClick={() => step(1)} aria-label="Next game">
									›
								</button>
							</div>
							<div className="dots" aria-hidden="true">
								{GAME_IDS.map((g) => (
									<span key={g} className={g === gameId ? 'on' : undefined} />
								))}
							</div>
							<p className="menu-goal">{intro.text}</p>
							<p className="menu-controls">{TOUCH ? intro.touch : intro.controls}</p>
							<div className="menu-best">{best > 0 ? `Best ${best}` : ' '}</div>
							<button className="btn" onClick={begin}>
								Play
							</button>
						</div>
					</div>
				)}

				{phase === 'paused' && (
					<div className="overlay">
						<h2>Paused</h2>
						<button className="btn" onClick={resume}>
							Resume
						</button>
						<div className="pause-actions">
							<button className="link-btn" onClick={begin}>
								Restart
							</button>
							<button className="link-btn" onClick={quit}>
								Quit to menu
							</button>
						</div>
					</div>
				)}

				{phase === 'over' && result && (
					<div className="overlay">
						<div className="end-card">
							<h2>{result.headline}</h2>
							<div className="score-big">{result.score}</div>
							<div className="menu-best">{isNewBest && result.score >= best ? 'New best!' : `Best ${best}`}</div>
							<dl className="run-stats">
								{result.stats.map((s) => (
									<div key={s.label}>
										<dt>{s.label}</dt>
										<dd>{s.value}</dd>
									</div>
								))}
							</dl>
							<SavePanel
								save={save}
								account={account?.address ?? null}
								runPlayer={runPlayer}
								score={result.score}
								onSave={saveScore}
								onConnect={onRequestConnect}
							/>
							<button className="btn" onClick={begin}>
								Play again
							</button>
							<button className="link-btn small" onClick={quit}>
								Quit to menu
							</button>
						</div>
					</div>
				)}
			</div>
		</div>
	);
}

function SavePanel(props: {
	save: SaveState;
	account: string | null;
	runPlayer: string | null;
	score: number;
	onSave: () => void;
	onConnect: () => void;
}) {
	const { save, account, runPlayer, score } = props;
	// a guest sees the connect link below Play again instead (rendered by the end card)
	if (!ON_CHAIN || score <= 0 || !account) return null;
	if (runPlayer !== account) return <p className="muted small">You signed in during this run. Your next run will be saved on Sui.</p>;

	switch (save.kind) {
		// the run saves on its own in the background; nothing shows until it is saved
		case 'idle':
		case 'saving':
		case 'error':
			return null;
		case 'saved': {
			const { outcome } = save;
			return (
				<div className="save-done" role="status">
					<p>
						Saved on Sui{outcome.sponsored ? ' (gas paid by the arcade)' : ''}.{' '}
						<a href={explorerTx(outcome.digest)} target="_blank" rel="noreferrer">
							View transaction
						</a>
					</p>
					{outcome.badges.length > 0 && (
						<div className="badges-earned">
							{outcome.badges.map((b) => (
								<figure key={`${b.game}-${b.tier}`}>
									<img src={`badges/${GAME_SLUGS[b.game]}-${TIER_NAMES[b.tier].toLowerCase()}.png`} alt="" width={64} height={64} />
									<figcaption>{TIER_NAMES[b.tier]} badge</figcaption>
								</figure>
							))}
						</div>
					)}
				</div>
			);
		}
	}
}
