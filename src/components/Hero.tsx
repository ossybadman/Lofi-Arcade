import { useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react';
import { BIG, drawBigLofi, ROOM, SIZE } from '../games/big-lofi';
import { shapes } from '../games/lofi';
import { onOutfit, outfit, type Outfit } from '../games/outfit';
import { CRACK, FACES, FRONT, GLINTS, HERO_ART, RIM, SEAMS, SHARDS, SHINE, line, type Ice } from './hero-ice';

const room = { viewBox: `${ROOM.x} ${ROOM.y} ${ROOM.w} ${ROOM.h}`, preserveAspectRatio: 'xMidYMax meet' };

/** The big Lofi beside the words, in what he wears: with the Sui flag on his ice, or lifting the Sui coin after a new best. */
export function Hero({ ice, coin }: { ice: Ice; coin: boolean }) {
	const on = useSyncExternalStore(onOutfit, outfit);
	const dressed = Object.keys(on).length > 0;
	return (
		<div className="hero" aria-hidden="true">
			{dressed && !coin && <Dressed on={on} coin={false} />}
			<svg {...room}>
				{!dressed && !coin && <image className="hero-art" href={HERO_ART} width={SIZE.w} height={SIZE.h} />}
				{ice === 'breaking' && SHARDS.map((s) => (
					<path key={s.path} className="shard" style={{ '--x': `${s.x}px`, '--y': `${s.y}px`, '--r': `${s.turn}deg` } as CSSProperties} d={s.path} fill={s.color} />
				))}
				{ice === 'whole' && (
					<g className="ice">
						{FACES.map(([corners, color]) => (
							<path key={line(corners)} d={line(corners, true)} fill={color} />
						))}
						<clipPath id="ice-front">
							<path d={line(FRONT, true)} />
						</clipPath>
						<path clipPath="url(#ice-front)" d={SHINE.map((s) => line(s, true)).join('')} fill="rgba(255,255,255,.24)" />
						<path className="seams" d={SEAMS.map((s) => line(s)).join('')} />
						<path className="crack" d={CRACK.map((s) => line(s)).join('')} pathLength={1} />
						<path className="edge" d={line(RIM)} />
					</g>
				)}
				{/* the snow under him fades into the scene on every side */}
				<defs>
					<linearGradient id="snow-sides">
						<stop offset=".04" stopColor="#000" />
						<stop offset=".16" stopColor="#fff" />
						<stop offset=".84" stopColor="#fff" />
						<stop offset=".95" stopColor="#000" />
					</linearGradient>
					<linearGradient id="snow-down" x2="0" y2="1">
						<stop stopColor="#e3effc" />
						<stop offset=".45" stopColor="#cfe2f8" />
						<stop offset="1" stopColor="#cfe2f8" stopOpacity="0" />
					</linearGradient>
					<mask id="snow-fade" maskUnits="userSpaceOnUse" x="-136" y="588" width="700" height="140">
						<rect x="-136" y="588" width="700" height="140" fill="url(#snow-sides)" />
					</mask>
				</defs>
				<g mask="url(#snow-fade)">
					<path d="M-126 660C-66 644 -26 628 34 631C94 634 154 645 214 644C274 643 304 638 364 638C434 638 504 652 554 660V708H-126Z" fill="url(#snow-down)" />
					<path d="M-126 660C-66 644 -26 628 34 631C94 634 154 645 214 644C274 643 304 638 364 638C434 638 504 652 554 660" fill="none" stroke="#fff" strokeWidth="4" />
				</g>
				{coin && <ellipse cx="214" cy="645" rx="124" ry="14" fill="rgba(20,45,90,.22)" />}
				{coin && !dressed && (
					<g className="lifting">
						<g transform={`translate(${BIG.x} ${BIG.y}) scale(${BIG.s / 20})`}>
							{[...shapes('coin'), ...shapes('up')].map((shape) => (
								<path key={shape.d} {...shape} />
							))}
						</g>
					</g>
				)}
			</svg>
			{coin && dressed && <Dressed on={on} coin />}
			{coin && (
				<svg {...room}>
					<g className="lifting">
						{GLINTS.map((d) => (
							<path key={d} className="glint" d={d} fill="#fff" />
						))}
					</g>
				</svg>
			)}
		</div>
	);
}

/** His picture with the flag. It is asked for right away, so that he never comes late in his clothes. */
const art = new Image();
art.src = HERO_ART;

/** The same Lofi in the same place, in his clothes. */
function Dressed({ on, coin }: { on: Outfit; coin: boolean }) {
	const ref = useRef<HTMLCanvasElement>(null);
	useLayoutEffect(() => {
		const canvas = ref.current;
		const c = canvas?.getContext('2d');
		if (!canvas || !c) return;
		const paint = () => {
			if (!coin && !art.naturalWidth) return;
			const dpr = Math.min(2, window.devicePixelRatio || 1);
			// a new size also clears it
			canvas.width = Math.round(canvas.clientWidth * dpr);
			canvas.height = Math.round(canvas.clientHeight * dpr);
			c.imageSmoothingQuality = 'high';
			c.scale(canvas.width / ROOM.w, canvas.height / ROOM.h);
			c.translate(-ROOM.x, -ROOM.y);
			drawBigLofi(c, coin, art);
		};
		art.addEventListener('load', paint);
		// this also paints him the first time, before the page shows
		const size = new ResizeObserver(paint);
		size.observe(canvas);
		return () => {
			art.removeEventListener('load', paint);
			size.disconnect();
		};
	}, [on, coin]);
	return <canvas ref={ref} className={coin ? 'lifting' : 'hero-art'} />;
}
