import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Sfx } from '../src/games/audio.js';

/** A stand in for the sound of a browser. It remembers how many were built and whether it may play. */
function standIn() {
	const built: { state: string; asked: number }[] = [];
	const any: object = new Proxy(() => undefined, { get: (_, name) => (name === Symbol.toPrimitive ? () => 0 : any), set: () => true, apply: () => any });
	class Context {
		state = 'suspended';
		asked = 0;
		sampleRate = 8000;
		currentTime = 0;
		destination = any;
		constructor() {
			built.push(this);
			return new Proxy(this, { get: (me, name) => (name in me ? Reflect.get(me, name) : name === 'createBuffer' ? () => ({ getChannelData: () => new Float32Array(8000) }) : () => any) });
		}
		resume = async () => void (this.asked++, (this.state = 'running'), Object.assign(built.at(-1)!, { state: 'running', asked: this.asked }));
		suspend = async () => void (this.state = 'suspended');
	}
	const heard: Record<string, () => void> = {};
	const page = { hidden: false, addEventListener: (name: string, then: () => void) => (heard[name] = then) };
	let timers = 0;
	Object.assign(globalThis, { document: page, window: { AudioContext: Context, setInterval: () => ++timers, clearInterval: () => timers-- } });
	return { built, page, heard, playing: () => timers > 0 };
}

test('the sound is built in the menu, and the tap on Play only switches it on', () => {
	const { built, playing } = standIn();
	const sfx = new Sfx();
	sfx.prepare();
	assert.deepEqual([built.length, built[0].asked, playing()], [1, 0, false], 'built, and still quiet');
	sfx.prepare();
	sfx.unlock();
	assert.deepEqual([built.length, built[0].asked, playing()], [1, 1, true], 'nothing new, and the music plays');
	sfx.unlock();
	assert.deepEqual([built.length, built[0].asked], [1, 1]);
});

test('a quick tap before that works as well, and music that is off stays off', () => {
	const { built, playing } = standIn();
	const sfx = new Sfx(false, false);
	sfx.unlock();
	assert.deepEqual([built.length, built[0].asked, playing()], [1, 1, false]);
	sfx.musicOn = true;
	assert.ok(playing());
	sfx.musicOn = false;
	assert.ok(!playing());
	sfx.unlock();
	assert.ok(!playing());
});

test('coming back to the page before the first tap plays nothing', () => {
	const { built, page, heard, playing } = standIn();
	const sfx = new Sfx();
	sfx.prepare();
	page.hidden = true;
	heard.visibilitychange();
	page.hidden = false;
	heard.visibilitychange();
	assert.deepEqual([built[0].asked, playing()], [0, false]);
	sfx.unlock();
	heard.visibilitychange();
	assert.equal(built[0].asked, 2, 'after it, the music goes on');
});

test('the page builds the sound while the menu is open, and gives the games their time by the pace of the screen', () => {
	const stage = readFileSync(new URL('../src/components/GameStage.tsx', import.meta.url), 'utf8');
	assert.match(stage, /sfxRef\.current\.prepare\(\)/);
	assert.match(stage, /pace\.next\(/);
});
