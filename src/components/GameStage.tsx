import { useCurrentAccount, useCurrentWallet, useWalletConnection } from '@mysten/dapp-kit-react';
import { isEnokiWallet } from '@mysten/enoki';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GAME_KEYS } from '../../shared/games';
import { ON_CHAIN } from '../config';
import { Sfx } from '../games/audio';
import { reduceMotion } from '../games/draw';
import { BlizzardGlide } from '../games/glide';
import { IcebergHop } from '../games/hop';
import { itemsOf } from '../games/outfit';
import { AvalancheRun } from '../games/runner';
import { SlipperySlope } from '../games/slide';
import { SnowballStack } from '../games/stack';
import { GAME_IDS, GAME_NAMES, H, W, type Game, type GameId, type RunResult } from '../games/types';
import { startRun, type EarnedBadge } from '../lib/api';
import { TIER_NAMES, badgeArt, collectionKey } from '../lib/badges';
import type { Collection } from '../lib/collection';
import { bestLine } from '../lib/best';
import { fetchArcade, fetchSnapshot } from '../lib/leaderboard';
import { quietly, saveRun } from '../lib/saves';
import { ItemArt } from './Closet';
import { Hero } from './Hero';
import { heroOn } from './hero-ice';
import { SnowAngel } from './SnowAngel';

export type Phase = 'menu' | 'playing' | 'paused' | 'over';

/** Camera zoom for both games: 0.85 draws the world 15% smaller than a tight fit. */
const ZOOM = 0.85;

/** Menu copy. Same shape for every game: one short goal line, one short controls line (touch wording on phones). */
const INTRO: Record<GameId, { text: string; controls: string; touch: string }> = {
	runner: { text: 'Outrun the avalanche.', controls: 'Steer with ← → or drag', touch: 'Drag to steer' },
	hop: { text: 'Hop across the floes before the ice cracks.', controls: 'Hold to charge, release to jump', touch: 'Hold to charge, release to jump' },
	glide: { text: 'Glide through the ice cave.', controls: 'Hold to climb, release to dive', touch: 'Hold to climb, release to dive' },
	stack: { text: 'Build the tallest snowball tower.', controls: 'Tap or press Space to drop', touch: 'Tap to drop' },
	slide: { text: 'Grab every coin, then slide to the door.', controls: 'Swipe or use the arrow keys', touch: 'Swipe to slide' },
};
const TOUCH = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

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

/** A run and its score. Each run holds its own token, so a slow save never touches the next run. */
interface Run {
	game: GameId;
	/** Proves to the server when the run started. Null if the server could not be reached. */
	token: Promise<string | null>;
	/** Set when the run ends. */
	score: number;
	/** Handed over to be saved. From then on lib/saves looks after it. */
	sent: boolean;
}

interface Props {
	gameId: GameId;
	onPick: (g: GameId) => void;
	/** Also tells whether the footer lies on bright snow in the game shown. */
	onPhaseChange: (p: Phase, snowy: boolean) => void;
	onScoreSaved: () => void;
}

export function GameStage({ gameId, onPick, onPhaseChange, onScoreSaved }: Props) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	/** Logical view size: the window scaled so it is at least W by H. */
	const viewRef = useRef({ w: W, h: H });
	const account = useCurrentAccount();
	const wallet = useCurrentWallet();
	const player = wallet && isEnokiWallet(wallet) ? account?.address : undefined;
	const queryClient = useQueryClient();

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
	const signingBackIn = useWalletConnection().status === 'reconnecting';
	// the page finds out that someone is still signed in just after it opens
	const [opened, setOpened] = useState(false);
	useEffect(() => {
		const t = setTimeout(() => setOpened(true));
		return () => clearTimeout(t);
	}, []);
	const bestLoading = !opened || signingBackIn || arcade.isLoading || snapshot.isLoading;

	const [phase, setPhase] = useState<Phase>('menu');
	const [result, setResult] = useState<RunResult | null>(null);
	/** Play again was just pressed: the ice round the big Lofi flies apart over the start of the new run. */
	const [breaking, setBreaking] = useState(false);
	useEffect(() => {
		if (!breaking) return;
		const t = setTimeout(() => setBreaking(false), 750);
		return () => clearTimeout(t);
	}, [breaking]);
	const [deviceBest, setDeviceBest] = useState(() => readBest(gameId));
	const best = Math.max(deviceBest, savedBest);
	const bestRef = useRef(best);
	bestRef.current = best;
	const [isNewBest, setIsNewBest] = useState(false);
	const newBest = isNewBest && !!result && result.score >= best;
	const newBestRef = useRef(newBest);
	newBestRef.current = newBest;
	const [muted, setMuted] = useState(readMuted);
	const [musicOn, setMusicOn] = useState(readMusicOn);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [badges, setBadges] = useState<EarnedBadge[]>([]);

	const sfxRef = useRef<Sfx>(null!);
	if (!sfxRef.current) sfxRef.current = new Sfx(readMuted(), readMusicOn());
	const phaseRef = useRef<Phase>('menu');
	const runRef = useRef<Run | null>(null);
	const gamesRef = useRef<Record<GameId, Game> | null>(null);

	const setPhaseBoth = (p: Phase) => {
		phaseRef.current = p;
		setPhase(p);
	};

	// Every finished run is saved the moment it ends, and players never have to think about it: the arcade does the
	// saving, and only needs to know whose score it is. A guest's last run waits here, in case they sign in.
	const save = useCallback(async () => {
		const run = runRef.current;
		if (!run?.score || run.sent || !player) return;
		run.sent = true;
		const earned = await saveRun({ game: run.game, score: run.score, player, at: Date.now(), token: null }, run.token);
		if (!earned) return;
		if (runRef.current === run) setBadges(earned);
		queryClient.setQueryData<Collection>(collectionKey(player), (have) => have && { ...have, badges: [...have.badges, ...earned] });
		onScoreSaved();
	}, [player, queryClient, onScoreSaved]);
	useEffect(() => void save(), [save]);

	const onOver = useCallback(
		(r: RunResult) => {
			setResult(r);
			setBadges([]);
			if (runRef.current) runRef.current.score = r.score;
			void save();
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
		[savedBest, save],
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
			// the footer's words fill the middle 20 pixels of its row; read from its style, as it is not on show during a run
			const row = getComputedStyle(document.querySelector('.site-foot')!);
			const foot = parseFloat(row.bottom) + parseFloat(row.height) / 2 + 10;
			for (const g of Object.values(gamesRef.current!)) g.resize(cw / scale, ch / scale, foot / scale);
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
	}, [gameId]);

	useEffect(() => onPhaseChange(phase, gamesRef.current![gameId].snowy), [phase, gameId, onPhaseChange]);

	const begin = useCallback(() => {
		sfxRef.current.unlock();
		const free = phaseRef.current === 'over' && heroOn('over', newBestRef.current).ice === 'whole' && !reduceMotion;
		setBreaking(free);
		if (free) sfxRef.current.shieldBreak();
		else sfxRef.current.click();
		const g = gamesRef.current![gameId];
		g.best = bestRef.current;
		g.start();
		setPhaseBoth('playing');
		runRef.current = ON_CHAIN ? { game: gameId, token: quietly(() => startRun(gameId).then((r) => r.token)), score: 0, sent: false } : null;
		canvasRef.current?.focus({ preventScroll: true });
	}, [gameId]);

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
		setResult(null);
		setPhaseBoth('menu');
	}, [gameId]);

	// main loop
	useEffect(() => {
		const ctx = canvasRef.current!.getContext('2d')!;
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
		// Leaving during the last second, while the end of a run still plays out, must not cost the score: skip to the result.
		const leave = () => {
			const g = gamesRef.current![gameId];
			for (let i = 0; i < 600 && g.state === 'ending'; i++) g.update(1 / 60);
		};
		const vis = () => {
			if (!document.hidden) return;
			leave();
			pause();
		};
		window.addEventListener('keydown', down);
		window.addEventListener('keyup', up);
		window.addEventListener('blur', blur);
		document.addEventListener('visibilitychange', vis);
		window.addEventListener('pagehide', leave);
		return () => {
			window.removeEventListener('keydown', down);
			window.removeEventListener('keyup', up);
			window.removeEventListener('blur', blur);
			document.removeEventListener('visibilitychange', vis);
			window.removeEventListener('pagehide', leave);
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
	const live = phase === 'playing' || phase === 'paused';
	const leaving = breaking && live;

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

				{(!live || leaving) && (
					<div className={`overlay with-hero ${leaving ? 'leaving' : phase}`} inert={leaving}>
						<Hero {...heroOn(leaving ? 'leaving' : phase === 'over' ? 'over' : 'menu', newBest)} />
						{phase === 'menu' && (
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
								<div className="menu-best">{bestLine(best, bestLoading)}</div>
								<button className="btn" onClick={begin}>
									Play
								</button>
							</div>
						)}
						{phase !== 'menu' && result && (
							<div className="end-card">
								<div className="end-score">
									<h2>{result.headline}</h2>
									<div className="score-big">{result.score}</div>
									<div className="menu-best">{newBest ? 'New best!' : `Best ${best}`}</div>
								</div>
								<div className="end-next">
									<dl className="run-stats">
										{result.stats.map((s) => (
											<div key={s.label}>
												<dt>{s.label}</dt>
												<dd>{s.value}</dd>
											</div>
										))}
									</dl>
									{badges.length > 0 && (
										<div className="badges-earned" role="status">
											{badges.map((b) => (
												<figure key={`${b.game}-${b.tier}`}>
													<span>
														<img src={badgeArt(b.game, b.tier)} alt="" width={64} height={64} />
														{itemsOf(GAME_KEYS[b.game], b.tier).map(({ id }) => (
															<ItemArt key={id} id={id} />
														))}
													</span>
													<figcaption>{TIER_NAMES[b.tier]} badge</figcaption>
												</figure>
											))}
										</div>
									)}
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
				)}

				{phase === 'paused' && (
					<div className="overlay with-hero paused">
						<SnowAngel />
						<div className="pause-card">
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
					</div>
				)}
			</div>
		</div>
	);
}
