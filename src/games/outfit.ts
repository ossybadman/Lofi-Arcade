/** What Lofi has on. Every badge gives him something to wear, in all the games. One thing fits in each place, and all places at once. */
import type { GameId } from './types';

/** The places on him. */
export type Place = 'back' | 'body' | 'legs' | 'feet' | 'hands' | 'hips' | 'neck' | 'head' | 'eyes';

const item = <const Id extends string>(id: Id, name: string, game: GameId, tier: number, place: Place) => ({ id, name, game, tier, place });

/** Bronze, silver and gold of each game. */
export const ITEMS = [
	item('goggles', 'Ski Goggles', 'runner', 0, 'eyes'),
	item('scarf', 'Scarf', 'runner', 0, 'neck'),
	item('pants', 'Snow Pants', 'runner', 1, 'legs'),
	item('boots', 'Boots', 'runner', 1, 'feet'),
	item('parka', 'Parka', 'runner', 2, 'body'),
	item('furhat', 'Fur Hat', 'runner', 2, 'head'),
	item('cap', 'Cap', 'slide', 0, 'head'),
	item('slides', 'Slides', 'slide', 0, 'feet'),
	item('tee', 'T-Shirt', 'slide', 1, 'body'),
	item('track', 'Track Pants', 'slide', 1, 'legs'),
	item('crown', 'Crown', 'slide', 2, 'head'),
	item('medal', 'Gold Medal', 'slide', 2, 'neck'),
	item('beanie', 'Beanie', 'stack', 0, 'head'),
	item('mittens', 'Mittens', 'stack', 0, 'hands'),
	item('gloves', 'Gloves', 'stack', 1, 'hands'),
	item('hoodie', 'Hoodie', 'stack', 1, 'body'),
	item('sweater', 'Sweater', 'stack', 2, 'body'),
	item('phones', 'Headphones', 'stack', 2, 'head'),
	item('cape', 'Cape', 'glide', 0, 'back'),
	item('bag', 'Belt Bag', 'glide', 0, 'hips'),
	item('overalls', 'Overalls', 'glide', 1, 'legs'),
	item('fleece', 'Fleece Jacket', 'glide', 1, 'body'),
	item('pack', 'Backpack', 'glide', 2, 'back'),
	item('helmet', 'Helmet', 'glide', 2, 'head'),
	item('ring', 'Swim Ring', 'hop', 0, 'hips'),
	item('jersey', 'Soccer Jersey', 'hop', 0, 'body'),
	item('shorts', 'Swim Shorts', 'hop', 1, 'legs'),
	item('sneakers', 'Sneakers', 'hop', 1, 'feet'),
	item('shades', 'Sunglasses', 'hop', 2, 'eyes'),
	item('hoops', 'Basketball Jersey', 'hop', 2, 'body'),
];
export type Item = (typeof ITEMS)[number];
export type ItemId = Item['id'];
export type Outfit = Partial<Record<Place, ItemId>>;

/** What the badge of a game gives him. */
export const itemsOf = (game: GameId, tier: number) => ITEMS.filter((it) => it.game === game && it.tier === tier);

/**
 * In this browser every account has its own clothes, kept under its address, so they are still there after signing out and in
 * again. Under the key alone stands whose Lofi was here last, to dress him from the first picture on. Before accounts had their
 * own, it was the clothes themselves.
 */
const KEY = 'lofi-outfit';
const place = (player: string) => (player ? `${KEY}-${player}` : KEY);

function read(key: string) {
	try {
		return localStorage.getItem(key) ?? '';
	} catch {
		return '';
	}
}
function write(key: string, what: string) {
	try {
		if (what) localStorage.setItem(key, what);
		else localStorage.removeItem(key);
	} catch {
		/* storage unavailable */
	}
}
/** When each game gave him one thing, this was the game that gave him what he had on. */
const clothes = (kept: string): Outfit => Object.fromEntries(kept.split(',').flatMap((id) => ITEMS.find((it) => it.id === id || (it.game === id && !it.tier)) ?? []).map((it) => [it.place, it.id]));

const last = read(KEY);
/** whose Lofi this is, or nothing while nobody is signed in */
let owner = last.startsWith('0x') ? last : '';
let worn = clothes(owner ? read(place(owner)) : last);
const listeners = new Set<() => void>();

function put(next: Outfit) {
	worn = next;
	for (const listener of listeners) listener();
}
/** The player changes his clothes, so that is what he has on next time. */
function change(next: Outfit) {
	write(place(owner), Object.values(next).join());
	put(next);
}

/** What he has on, by place. The same object until something changes. */
export const outfit = () => worn;

/** Lofi is with this account now, and has on what it dressed him in last. With nobody signed in he has nothing on. */
export function dress(player = '') {
	if (player === owner && player) return;
	// clothes that are nobody's yet are from before accounts had their own
	const found = owner || !player ? '' : read(KEY);
	owner = player;
	if (found && !read(place(player))) write(place(player), found);
	write(KEY, player);
	put(player ? clothes(read(place(player))) : {});
}

/** Puts it on him, in place of what he had there. */
export const wear = (id: ItemId) => change({ ...worn, [ITEMS.find((it) => it.id === id)!.place]: id });

const without = (stays: (item: Item) => boolean): Outfit => Object.fromEntries(Object.entries(worn).filter(([, id]) => stays(ITEMS.find((it) => it.id === id)!)));

export const takeOff = (id: ItemId) => change(without((it) => it.id !== id));

/** Takes off everything he may not keep on. It is not forgotten: once he may wear it again, he does. */
export function keepOnly(may: (item: Item) => boolean) {
	const kept = without(may);
	if (Object.keys(kept).length < Object.keys(worn).length) put(kept);
}

export function onOutfit(listener: () => void) {
	listeners.add(listener);
	return () => void listeners.delete(listener);
}
