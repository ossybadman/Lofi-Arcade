import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BlizzardGlide } from '../src/games/glide.js';
import { IcebergHop } from '../src/games/hop.js';
import { dress, ITEMS, itemsOf, keepOnly, outfit, takeOff, wear, type ItemId } from '../src/games/outfit.js';
import { AvalancheRun } from '../src/games/runner.js';
import { SlipperySlope } from '../src/games/slide.js';
import { SnowballStack } from '../src/games/stack.js';
import { GAME_IDS, GAME_NAMES, type Game, type GameId } from '../src/games/types.js';
import { Paper, standInBrowser } from './paper.js';

const GAMES = { runner: AvalancheRun, stack: SnowballStack, hop: IcebergHop, slide: SlipperySlope, glide: BlizzardGlide };
const undress = () => keepOnly(() => false);
/** A color each thing brings more of. */
const MARK: Record<ItemId, string> = {
	goggles: '#ff8a5b', pants: '#9b6427', parka: '#fdc023',
	cap: '#24345e', tee: '#4da2ff', crown: '#ffcf4a',
	beanie: '#3f74e8', gloves: '#e2483d', sweater: '#2f9e6b',
	cape: '#2b66e0', overalls: '#4a78bd', pack: '#2b3142',
	ring: '#4da2ff', shorts: '#ff7a59', shades: '#10141f',
	scarf: '#e2483d', boots: '#8a5a2b', helmet: '#ff6b35',
	furhat: '#8a5a2b', slides: '#f4f8ff', track: '#24345e', medal: '#ffcf4a',
	mittens: '#3f74e8', hoodie: '#8fa6c4', phones: '#8b5cf6',
	bag: '#1fb5a8', fleece: '#f1e2c4',
	jersey: '#eef6ff', sneakers: '#ff7a59', hoops: '#2b66e0',
};

/** Every color a game draws with on the first moment of a run, always in the same world. */
function colors(id: GameId) {
	standInBrowser();
	const chance = Math.random;
	let seed = 7;
	Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const sfx = new Proxy({}, { get: () => () => undefined });
	const game: Game = new GAMES[id]({ sfx, onOver() {} } as never);
	game.resize(1130, 635, 37);
	game.start();
	game.update(1 / 60);
	const paper = new Paper();
	game.draw(paper.getContext() as never, 1, 1 / 60);
	Math.random = chance;
	return [...paper.colors, ...paper.stops].filter((c) => typeof c === 'string');
}
const count = (list: unknown[], color: string) => list.filter((c) => c === color).length;

function storage(kept: Record<string, string> = {}) {
	Object.assign(globalThis, {
		localStorage: {
			getItem: (k: string) => kept[k] ?? null,
			setItem: (k: string, v: string) => void (kept[k] = v),
			removeItem: (k: string) => void delete kept[k],
		},
	});
	return kept;
}

test('every badge gives Lofi two things of its own to wear, and they are in the order of the menu', () => {
	for (const game of GAME_IDS) for (const tier of [0, 1, 2]) assert.equal(itemsOf(game, tier).length, 2, `${GAME_NAMES[game]}, ${tier}`);
	const places = ITEMS.map((item) => GAME_IDS.indexOf(item.game) * 3 + item.tier);
	assert.deepEqual(places, [...places].sort((a, b) => a - b));
	for (const key of ['id', 'name'] as const) assert.equal(new Set(ITEMS.map((item) => item[key])).size, ITEMS.length, `two items have the same ${key}`);
});

test('he wears a shirt, pants, goggles, a swim ring and a cape, all at once', () => {
	storage();
	undress();
	const all: ItemId[] = ['tee', 'pants', 'goggles', 'ring', 'cape'];
	for (const id of all) wear(id);
	assert.deepEqual(Object.values(outfit()).sort(), [...all].sort());
	undress();
	assert.deepEqual(outfit(), {});
});

test('one thing goes in each place: what he puts on takes the place of what was there', () => {
	storage();
	undress();
	wear('cap');
	wear('goggles');
	wear('beanie');
	assert.deepEqual(outfit(), { head: 'beanie', eyes: 'goggles' });
	takeOff('cap');
	assert.deepEqual(outfit(), { head: 'beanie', eyes: 'goggles' }, 'the cap was off already');
	takeOff('beanie');
	assert.deepEqual(outfit(), { eyes: 'goggles' });
	undress();
});

test('he keeps only what the player has the badges for', () => {
	storage();
	undress();
	for (const id of ['cap', 'tee', 'boots'] as const) wear(id);
	keepOnly((item) => item.game === 'slide' && item.tier === 0);
	assert.deepEqual(outfit(), { head: 'cap' });
	const before = outfit();
	keepOnly(() => true);
	assert.equal(outfit(), before, 'nothing changes when he may keep it all');
	undress();
});

for (const id of GAME_IDS) {
	test(`${GAME_NAMES[id]}: Lofi wears what the player picked, and nothing until then`, () => {
		undress();
		const plain = colors(id);
		for (const item of ITEMS) {
			undress();
			wear(item.id);
			assert.ok(count(colors(id), MARK[item.id]) > count(plain, MARK[item.id]), item.name);
		}
		undress();
	});
}

test('Lofi still has it all on when the page is opened again, until the player takes it off', async () => {
	const kept = storage();
	undress();
	wear('cape');
	wear('boots');
	assert.deepEqual(Object.keys(kept), ['lofi-outfit']);
	const again = await import(`../src/games/outfit.js?${Math.random()}`);
	assert.deepEqual(again.outfit(), { back: 'cape', feet: 'boots' });
	takeOff('cape');
	takeOff('boots');
	assert.deepEqual(kept, {});
});

test('every account has its own clothes, and they are still there after signing out and in again', () => {
	storage();
	dress('0xa');
	for (const id of ['cape', 'boots'] as const) wear(id);
	dress();
	assert.deepEqual(outfit(), {}, 'signed out');
	dress('0xb');
	assert.deepEqual(outfit(), {}, 'another account starts with nothing on');
	wear('cap');
	dress();
	dress('0xa');
	assert.deepEqual(outfit(), { back: 'cape', feet: 'boots' });
	takeOff('cape');
	dress('0xb');
	assert.deepEqual(outfit(), { head: 'cap' }, 'also from one account straight to the other');
	dress('0xa');
	assert.deepEqual(outfit(), { feet: 'boots' });
	dress();
});

test('a signed in player finds him dressed from the first picture on when the page is opened again', async () => {
	storage();
	dress('0xa');
	wear('cape');
	const again = await import(`../src/games/outfit.js?${Math.random()}`);
	assert.deepEqual(again.outfit(), { back: 'cape' });
	again.dress('0xa');
	assert.deepEqual(again.outfit(), { back: 'cape' });
	again.dress();
	const out = await import(`../src/games/outfit.js?${Math.random()}`);
	assert.deepEqual(out.outfit(), {}, 'and nobody else does');
	dress();
});

test('what he may not wear right now is off, but not forgotten', () => {
	storage();
	dress('0xa');
	for (const id of ['cape', 'cap'] as const) wear(id);
	keepOnly((item) => item.id === 'cap');
	assert.deepEqual(outfit(), { head: 'cap' });
	dress();
	dress('0xa');
	assert.deepEqual(outfit(), { back: 'cape', head: 'cap' });
	dress();
});

test('clothes from the time before accounts had their own go to whoever is signed in then', async () => {
	storage({ 'lofi-outfit': 'cape,boots' });
	const again = await import(`../src/games/outfit.js?${Math.random()}`);
	assert.deepEqual(again.outfit(), { back: 'cape', feet: 'boots' });
	again.dress('0xa');
	assert.deepEqual(again.outfit(), { back: 'cape', feet: 'boots' });
	again.dress('0xb');
	assert.deepEqual(again.outfit(), {});
	again.dress('0xa');
	assert.deepEqual(again.outfit(), { back: 'cape', feet: 'boots' });
});

test('the page dresses him for the account that is signed in, and signing out forgets nothing', () => {
	const wallet = readFileSync(new URL('../src/components/Wallet.tsx', import.meta.url), 'utf8');
	assert.match(wallet, /if \(player\) dress\(player\);/);
	assert.match(wallet, /dress\(\);\s+if \(demo\) closeDemo\(\);\s+else void dAppKit\.disconnectWallet\(\);/);
	assert.ok(wallet.indexOf('dress(player)') < wallet.indexOf('keepOnly(opens('), 'first his clothes, then what he may keep on');
	assert.doesNotMatch(wallet, /keepOnly\(\(\) => false\)/);
});

test('what he had on when each game gave him one thing is still on him', async () => {
	const was: Record<GameId, object> = { runner: { eyes: 'goggles' }, slide: { head: 'cap' }, stack: { head: 'beanie' }, glide: { back: 'cape' }, hop: { hips: 'ring' } };
	for (const [game, on] of Object.entries(was)) {
		storage({ 'lofi-outfit': game });
		const again = await import(`../src/games/outfit.js?${Math.random()}`);
		assert.deepEqual(again.outfit(), on, game);
	}
});

test('something unknown in the storage is nothing to wear', async () => {
	storage({ 'lofi-outfit': 'tiara,boots,,constructor' });
	const again = await import(`../src/games/outfit.js?${Math.random()}`);
	assert.deepEqual(again.outfit(), { feet: 'boots' });
});
