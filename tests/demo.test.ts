import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoTokenMatches } from '../api/_lib/demo.js';

test('the demo link opens only for the secret token', () => {
	process.env.DEMO_TOKEN = 'recording-secret-token';
	assert.equal(demoTokenMatches('recording-secret-token'), true);
	assert.equal(demoTokenMatches('recording-secret-tokeN'), false);
	assert.equal(demoTokenMatches(''), false);
	assert.equal(demoTokenMatches('short'), false);
	delete process.env.DEMO_TOKEN;
	assert.equal(demoTokenMatches('recording-secret-token'), false);
});
