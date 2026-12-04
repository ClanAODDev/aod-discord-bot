const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { VoiceSessions, formatDuration } = require('../voice-sessions');

function sessions(initial, options = {}) {
	const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'voice-sessions-'));
	const filePath = path.join(directory, 'sessions.json');
	if (initial) {
		fs.writeFileSync(filePath, JSON.stringify(initial));
	}
	return { filePath, store: new VoiceSessions(filePath, { debounceMs: 0, ...options }).load() };
}

test('starting a session records the time once', () => {
	const { store } = sessions();
	assert.equal(store.start('a', 100), true);
	assert.equal(store.start('a', 500), false);
	assert.equal(store.startedAt('a'), 100);
});

test('ending a session removes it', () => {
	const { store } = sessions();
	store.start('a', 100);
	assert.equal(store.end('a'), true);
	assert.equal(store.end('a'), false);
	assert.equal(store.startedAt('a'), undefined);
});

test('longest lists the oldest session first', () => {
	const { store } = sessions();
	store.start('new', 300);
	store.start('old', 100);
	store.start('mid', 200);
	assert.deepEqual(store.longest().map(entry => entry.channelId), ['old', 'mid', 'new']);
});

test('reconcile keeps live sessions, drops emptied ones and starts new ones', () => {
	const { store } = sessions({ kept: 100, gone: 200 });
	store.reconcile(['kept', 'fresh'], 900);
	assert.equal(store.startedAt('kept'), 100);
	assert.equal(store.startedAt('gone'), undefined);
	assert.equal(store.startedAt('fresh'), 900);
});

test('sessions survive a restart', async () => {
	const { store, filePath } = sessions();
	store.start('a', 100);
	await store.flush();
	const restarted = new VoiceSessions(filePath).load();
	assert.equal(restarted.startedAt('a'), 100);
});

test('a missing or corrupt file loads as empty', () => {
	const { store, filePath } = sessions();
	assert.deepEqual(store.longest(), []);
	fs.writeFileSync(filePath, '{not json');
	assert.deepEqual(new VoiceSessions(filePath).load().longest(), []);
});

test('non-numeric saved values are ignored', () => {
	const { store } = sessions({ good: 100, bad: 'x' });
	assert.deepEqual(store.longest().map(entry => entry.channelId), ['good']);
});

test('formats durations compactly', () => {
	assert.equal(formatDuration(30 * 1000), '0m');
	assert.equal(formatDuration(14 * 60000), '14m');
	assert.equal(formatDuration((2 * 60 + 14) * 60000), '2h 14m');
	assert.equal(formatDuration((26 * 60) * 60000), '1d 2h');
});
