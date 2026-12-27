import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent } from 'react';
import { reduceMotion } from '../games/draw';
import { drawItem } from '../games/item-art';
import { ITEMS, onOutfit, outfit, takeOff, wear, type Item, type ItemId } from '../games/outfit';
import { Portrait } from '../games/portrait';
import { GAME_IDS, GAME_NAMES } from '../games/types';
import { TIER_NAMES } from '../lib/badges';
import { opens, type Collection } from '../lib/collection';

/** What the badges give, in rows of Bronze, Silver and Gold: two things for each badge, under its game. */
const ROWS = TIER_NAMES.map((_, tier) => ITEMS.filter((item) => item.tier === tier));

/** Everything Lofi can wear. A tap puts a thing on him, another tap takes it off, and he can wear many at once. */
export function Closet({ collection = { badges: [], items: [] } }: { collection?: Collection }) {
	const on = useSyncExternalStore(onOutfit, outfit);
	const [looked, setLooked] = useState<Item>();
	const open = opens(collection);
	const look = (item: Item) => ({
		onFocus: () => setLooked(item),
		onPointerEnter: () => setLooked(item),
		// a finger has no other way to ask what a thing is, so its name stays
		onPointerLeave: (e: PointerEvent) => e.pointerType === 'mouse' && setLooked(undefined),
	});

	return (
		<section className="closet">
			<header>
				<h2>Dress Lofi</h2>
				<span>{looked && (open(looked) ? looked.name : source(looked))}</span>
			</header>
			<ul>
				{ROWS.flat().map((item) => {
					const worn = on[item.place] === item.id;
					return (
						<li key={item.id} style={{ '--game': GAME_IDS.indexOf(item.game) + 1 } as CSSProperties}>
							{open(item) ? (
								<button className={`item tier-${item.tier}`} aria-pressed={worn} aria-label={item.name} {...look(item)} onClick={() => (worn ? takeOff : wear)(item.id)}>
									<ItemArt id={item.id} />
								</button>
							) : (
								<button className="item" aria-disabled aria-label={`${item.name}, comes with ${source(item)}`} {...look(item)} onClick={() => setLooked(item)}>
									<ItemArt id={item.id} />
								</button>
							)}
						</li>
					);
				})}
			</ul>
		</section>
	);
}

/** The badge a thing comes with. */
const source = ({ game, tier }: Item) => `${TIER_NAMES[tier]} in ${GAME_NAMES[game]}`;

/** A small picture of one thing. */
export function ItemArt({ id }: { id: ItemId }) {
	const paint = useCallback(
		(canvas: HTMLCanvasElement | null) => {
			const c = canvas?.getContext('2d');
			if (!canvas || !c) return;
			c.clearRect(0, 0, canvas.width, canvas.height);
			drawItem(c, id, canvas.width);
		},
		[id],
	);
	return <canvas ref={paint} width={96} height={96} />;
}

/** Lofi in the snow, in what he wears right now. */
export function LofiPicture() {
	const ref = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		const canvas = ref.current;
		const c = canvas?.getContext('2d');
		if (!canvas || !c) return;
		const picture = new Portrait();
		const start = performance.now();
		let changed = -Infinity;
		let frame = 0;
		const paint = (now: number) => {
			const { clientWidth: w, clientHeight: h } = canvas;
			const dpr = Math.min(2, window.devicePixelRatio || 1);
			const [wide, high] = [Math.round(w * dpr), Math.round(h * dpr)];
			if (canvas.width !== wide || canvas.height !== high) [canvas.width, canvas.height] = [wide, high];
			c.setTransform(dpr, 0, 0, dpr, 0, 0);
			picture.draw(c, w, h, (now - start) / 1000, (now - changed) / 1000);
			if (!reduceMotion) frame = requestAnimationFrame(paint);
		};
		const forget = onOutfit(() => {
			changed = performance.now();
			if (reduceMotion) paint(changed);
		});
		const size = new ResizeObserver(() => reduceMotion && paint(performance.now()));
		size.observe(canvas);
		paint(start);
		return () => {
			forget();
			size.disconnect();
			cancelAnimationFrame(frame);
		};
	}, []);
	return (
		<div className="lofi-picture">
			<canvas ref={ref} role="img" aria-label="Lofi in his clothes" />
		</div>
	);
}
