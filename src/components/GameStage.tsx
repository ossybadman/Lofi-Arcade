import { useCurrentAccount, useCurrentWallet } from '@mysten/dapp-kit-react';
import { isEnokiWallet } from '@mysten/enoki';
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
import { finishRun, requestSnapshot, startRun } from '../lib/api';
import { submitScore, type SubmitOutcome } from '../lib/chain';

export type Phase = 'menu' | 'playing' | 'paused' | 'over';

/** Camera zoom for both games: 0.85 draws the world 15% smaller than a tight fit. */
const ZOOM = 0.85;

const INTRO: Record<GameId, { text: string; controls: string }> = {
	runner: {
		text: 'An avalanche is right behind Lofi. Dodge trees, rocks and rolling snowballs. Grab Sui ice coins, hit ramps for big air and pick up shields and magnets.',
		controls: 'Steer with ← → or A / D, or drag left and right. Space pauses.',
	},
	stack: {
		text: 'Help Lofi build the tallest snow tower. Drop each snowball onto the one below. Land off-centre and the tower leans. Watch for wind higher up.',
		controls: 'Tap, click or press Space to drop.',
	},
	hop: {
		text: 'Help Lofi cross the icy sea. Hold to charge a jump, let go to leap. Land in the middle of a floe for a Perfect. Grab fish, and get off cracked ice fast.',
		controls: 'Hold the screen, mouse button or Space to charge. The power bar rises and falls, so time your release.',
	},
	slide: {
		text: 'Lofi slides until he hits a rock or the edge. Reach the cave in as few moves as you can, and solve as many puzzles as possible in 90 seconds.',
		controls: 'Swipe, use the arrow keys / WASD, or tap beside Lofi. R restarts a puzzle.',
	},
	glide: {
		text: 'Lofi rides the blizzard on a kite through an ice cave. Hold to climb, let go to dive. Collect golden flakes and stay off the walls and icicles.',
		controls: 'Hold the screen, mouse button or Space to climb. Let go to dive.',
	},
};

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

	const [phase, setPhase] = useState<Phase>('menu');
	const [result, setResult] = useState<RunResult | null>(null);
	const [best, setBest] = useState(() => readBest(gameId));
	const [isNewBest, setIsNewBest] = useState(false);
	const [muted, setMuted] = useState(readMuted);
	const [save, setSave] = useState<SaveState>({ kind: 'idle' });
	const [runPlayer, setRunPlayer] = useState<string | null>(null);

	const sfxRef = useRef(new Sfx(readMuted()));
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
			const nb = r.score > prev;
			setIsNewBest(nb);
			if (nb) {
				writeBest(r.game, r.score);
				setBest(r.score);
				sfxRef.current.newBest();
			} else sfxRef.current.over();
			setPhaseBoth('over');
		},
		[],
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
			const dpr = Math.min(2, window.devicePixelRatio || 1);
			canvas.width = Math.round(cw * dpr);
			canvas.height = Math.round(ch * dpr);
			ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
			viewRef.current = { w: cw / scale, h: ch / scale };
			for (const g of Object.values(gamesRef.current!)) g.resize(cw / scale, ch / scale);
		};
		fit();
		const ro = new ResizeObserver(fit);
		ro.observe(canvas);
		return () => ro.disconnect();
	}, []);

	useEffect(() => onPhaseChange(phase), [phase, onPhaseChange]);

	// switching games resets to the menu
	useEffect(() => {
		for (const g of Object.values(gamesRef.current!)) {
			g.state = 'idle';
			g.reset();
		}
		setPhaseBoth('menu');
		setResult(null);
		setBest(readBest(gameId));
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
		const frame = (now: number) => {
			const dt = Math.min(0.033, (now - last) / 1000);
			last = now;
			const g = gamesRef.current![gameId];
			if (g.state === 'play' || g.state === 'ending') g.update(dt);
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
			// the connect dialog has its own buttons; leave the keyboard to it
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
			setSave({ kind: 'error', message: 'This run was not registered with the server. Connect before you start a run to save it.' });
			return;
		}
		try {
			setSave({ kind: 'saving', step: 'Checking your run…' });
			const { ticket } = await finishRun(token, result.score);
			setSave({ kind: 'saving', step: isZkLogin ? 'Saving to Sui…' : 'Approve the transaction in your wallet…' });
			const outcome = await submitScore(account.address, ticket);
			setSave({ kind: 'saved', outcome });
			tokenRef.current = null;
			void requestSnapshot().then(() => onScoreSaved());
			onScoreSaved();
		} catch (e) {
			setSave({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
		}
	}, [account, isZkLogin, onScoreSaved, result]);

	// zkLogin players have no wallet popup, so save their runs automatically
	useEffect(() => {
		if (phase === 'over' && result && isZkLogin && ON_CHAIN && runPlayer === account?.address && save.kind === 'idle' && result.score > 0) {
			void saveScore();
		}
	}, [phase, result, isZkLogin, runPlayer, account?.address, save.kind, saveScore]);

	const toggleMute = () => {
		const m = !muted;
		setMuted(m);
		sfxRef.current.muted = m;
		try {
			localStorage.setItem('lofi-muted', m ? '1' : '0');
		} catch {
			/* ignore */
		}
	};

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
					<button className="icon-btn" onClick={toggleMute} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>
						{muted ? 'Sound off' : 'Sound on'}
					</button>
				</div>

				{phase === 'menu' && (
					<div className="overlay menu">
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
						<p>{intro.text}</p>
						<p className="muted small">{intro.controls}</p>
						{best > 0 && <div className="stat-line">Your best: {best}</div>}
						<button className="btn" onClick={begin}>
							Play
						</button>
						<p className="keys">
							<kbd>Space</kbd> to start <span aria-hidden="true">·</span> <kbd>←</kbd> <kbd>→</kbd> to switch game
						</p>
						{ON_CHAIN && !account && (
							<button className="link-btn" onClick={onRequestConnect}>
								Connect first to save scores on Sui
							</button>
						)}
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
						<p className="keys">
							<kbd>Space</kbd> resume <span aria-hidden="true">·</span> <kbd>Q</kbd> quit
						</p>
					</div>
				)}

				{phase === 'over' && result && (
					<div className="overlay">
						<h2>{result.headline}</h2>
						<div className="score-big">{result.score}</div>
						{isNewBest ? <div className="stat-line">New best!</div> : <div className="muted small">Your best: {best}</div>}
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
						<div className="pause-actions">
							<button className="link-btn" onClick={quit}>
								Quit to menu
							</button>
						</div>
						<p className="keys">
							<kbd>Space</kbd> play again <span aria-hidden="true">·</span> <kbd>Q</kbd> quit
						</p>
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
	if (!ON_CHAIN) return <p className="muted small">Saving scores on Sui is not switched on for this site yet.</p>;
	if (score <= 0) return null;
	if (!account)
		return (
			<button className="link-btn" onClick={props.onConnect}>
				Connect a wallet or sign in with Google to save your next run on Sui
			</button>
		);
	if (runPlayer !== account) return <p className="muted small">You connected during this run. Your next run can be saved on Sui.</p>;

	switch (save.kind) {
		case 'idle':
			return (
				<button className="btn btn-sui" onClick={props.onSave}>
					Save score on Sui
				</button>
			);
		case 'saving':
			return (
				<p className="save-status" role="status">
					<span className="spinner" aria-hidden="true" /> {save.step}
				</p>
			);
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
		case 'error':
			return (
				<div className="save-error" role="alert">
					<p>{save.message}</p>
					<button className="link-btn" onClick={props.onSave}>
						Try again
					</button>
				</div>
			);
	}
}
