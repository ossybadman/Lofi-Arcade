import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GAME_ID, GAME_KEYS } from '../shared/games.js';
import { bestBadge } from '../src/lib/best-badge.js';

const [BRONZE, SILVER, GOLD] = [0, 1, 2];

test('every game has its three badges, a big picture for Sui and a light one for the page', () => {
	const read = (path: string) => readFileSync(new URL(`../public/badges/${path}`, import.meta.url));
	for (const game of GAME_KEYS)
		for (const tier of ['bronze', 'silver', 'gold']) {
			const big = read(`${game}-${tier}.png`);
			assert.deepEqual([big.toString('latin1', 1, 4), big.readUInt32BE(16), big.readUInt32BE(20)], ['PNG', 512, 512], `${game} ${tier}`);
			const light = read(`small/${game}-${tier}.webp`);
			assert.equal(light.toString('latin1', 8, 12), 'WEBP');
			assert.ok(light.length < 30_000, `${game} ${tier} is ${light.length} bytes`);
		}
});

test('no picture is there for a badge that is not', () => {
	const names = GAME_KEYS.flatMap((game) => ['bronze', 'silver', 'gold'].map((tier) => `${game}-${tier}`)).sort();
	const kept = (folder: string, kind: string) => readdirSync(new URL(`../public/${folder}`, import.meta.url)).filter((file) => file.endsWith(kind)).map((file) => file.slice(0, -kind.length)).sort();
	assert.deepEqual(kept('badges', '.png'), names);
	assert.deepEqual(kept('badges/small', '.webp'), names);
});

test('the circle shows the highest badge a player has', () => {
	const badges = [
		{ game: GAME_ID.runner, tier: BRONZE },
		{ game: GAME_ID.glide, tier: GOLD },
		{ game: GAME_ID.glide, tier: BRONZE },
		{ game: GAME_ID.hop, tier: SILVER },
	];
	assert.deepEqual(bestBadge(badges), { game: GAME_ID.glide, tier: GOLD });
	assert.equal(bestBadge([]), undefined);
});

test('between two equal badges it picks the first game in the menu, whatever order they arrive in', () => {
	const hop = { game: GAME_ID.hop, tier: SILVER };
	const slide = { game: GAME_ID.slide, tier: SILVER };
	assert.deepEqual(bestBadge([slide, hop]), slide);
	assert.deepEqual(bestBadge([hop, slide]), slide);
});
