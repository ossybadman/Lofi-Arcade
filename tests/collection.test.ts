import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GAME_ID, GAME_KEYS } from '../shared/games.js';
import { ITEMS } from '../src/games/outfit.js';
import { opens, sortOut, type Collection } from '../src/lib/collection.js';

const [BRONZE, SILVER, GOLD] = [0, 1, 2];
/** What comes with each badge, in the order of the games on Sui. */
const WITH = GAME_KEYS.flatMap((game) => [BRONZE, SILVER, GOLD].map((tier) => ITEMS.filter((item) => item.game === game && item.tier === tier).map((item) => item.name)));

test('badges and things to wear come from Sui in one list, and their pictures say which is which', () => {
	const held = (name: string, game: number, tier: number, picture: string) => ({ json: { name, game, tier, score: '50', image_url: `https://example.com/${picture}.png` } });
	assert.deepEqual(sortOut([held('Snowball Stack Silver Badge', 1, SILVER, 'badges/stack-silver'), held('Gloves', 1, SILVER, 'items/gloves'), held('Crown', 3, GOLD, 'items/crown')]), {
		badges: [{ game: 1, tier: SILVER }],
		items: ['Gloves', 'Crown'],
	});
	assert.deepEqual(sortOut([]), { badges: [], items: [] });
});

/** The names of what a player can dress him in. */
const opened = (held: Partial<Collection>) => ITEMS.filter(opens({ badges: [], items: [], ...held })).map((item) => item.name);

test('a badge opens what comes with it, and nothing else', () => {
	assert.deepEqual(opened({}), []);
	WITH.forEach((names, i) => assert.deepEqual(opened({ badges: [{ game: Math.floor(i / 3), tier: i % 3 }] }), names));
	assert.ok(opened({ badges: [{ game: GAME_ID.slide, tier: GOLD }] }).includes('Crown'));
	assert.equal(opened({ badges: GAME_KEYS.flatMap((_, game) => [BRONZE, SILVER, GOLD].map((tier) => ({ game, tier }))) }).length, ITEMS.length);
});

test('who holds a thing can wear it, even without its badge: it is an NFT that players can pass on', () => {
	assert.deepEqual(opened({ items: ['Crown', 'Beanie'] }), ['Crown', 'Beanie']);
	assert.deepEqual(opened({ badges: [{ game: GAME_ID.stack, tier: BRONZE }], items: ['Crown'] }), ['Crown', ...WITH[GAME_ID.stack * 3]]);
});

test('the contract gives each badge what it has here, by the same names', () => {
	const move = readFileSync(new URL('../move/lofi_arcade/sources/arcade.move', import.meta.url), 'utf8');
	const [body] = move.match(/fun things_to_wear\([\s\S]*?\n}/)!;
	const lists = [...body.matchAll(/vector\[(b"[^\]]*)\]/g)].map(([, list]) => [...list.matchAll(/b"([^"]+)"/g)].map(([, name]) => name));
	assert.deepEqual(lists, WITH);
});

test('every thing has a picture for Sui under its name, as big as those of the badges, and there is no other', () => {
	const folder = new URL('../public/items/', import.meta.url);
	const files = ITEMS.map(({ name }) => `${name.toLowerCase().replaceAll(' ', '-')}.png`);
	assert.deepEqual(readdirSync(folder).sort(), [...files].sort());
	for (const file of files) {
		const png = readFileSync(new URL(file, folder));
		assert.deepEqual([png.toString('latin1', 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)], ['PNG', 512, 512], file);
	}
});
