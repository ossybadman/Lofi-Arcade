import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAME_ID } from '../shared/games.js';
import { bestBadge } from '../src/lib/best-badge.js';

const [BRONZE, SILVER, GOLD] = [0, 1, 2];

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
