/* jshint esversion: 11 */

const fs = require('node:fs');
const path = require('node:path');

class VoiceSessions {
	constructor(filePath, options = {}) {
		this.filePath = filePath;
		this.now = options.now || (() => Date.now());
		this.debounceMs = options.debounceMs ?? 1000;
		this.sessions = {};
		this.timer = null;
		this.pending = Promise.resolve();
	}

	load() {
		try {
			const saved = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
			this.sessions = {};
			for (const [channelId, startedAt] of Object.entries(saved)) {
				if (Number.isFinite(startedAt)) {
					this.sessions[channelId] = startedAt;
				}
			}
		} catch (error) {
			this.sessions = {};
		}
		return this;
	}

	start(channelId, at = this.now()) {
		if (this.sessions[channelId] !== undefined) {
			return false;
		}
		this.sessions[channelId] = at;
		this.scheduleSave();
		return true;
	}

	end(channelId) {
		if (this.sessions[channelId] === undefined) {
			return false;
		}
		delete this.sessions[channelId];
		this.scheduleSave();
		return true;
	}

	startedAt(channelId) {
		return this.sessions[channelId];
	}

	reconcile(occupiedChannelIds, at = this.now()) {
		const occupied = new Set(occupiedChannelIds);
		let changed = false;
		for (const channelId of Object.keys(this.sessions)) {
			if (!occupied.has(channelId)) {
				delete this.sessions[channelId];
				changed = true;
			}
		}
		for (const channelId of occupied) {
			if (this.sessions[channelId] === undefined) {
				this.sessions[channelId] = at;
				changed = true;
			}
		}
		if (changed) {
			this.scheduleSave();
		}
	}

	longest() {
		return Object.entries(this.sessions)
			.map(([channelId, startedAt]) => ({ channelId, startedAt }))
			.sort((a, b) => a.startedAt - b.startedAt);
	}

	scheduleSave() {
		if (this.timer) {
			return;
		}
		this.timer = setTimeout(() => {
			this.timer = null;
			this.write();
		}, this.debounceMs);
		this.timer.unref();
	}

	flush() {
		if (this.timer) {
			clearTimeout(this.timer);
			this.timer = null;
			this.write();
		}
		return this.pending;
	}

	write() {
		const snapshot = JSON.stringify(this.sessions);
		const temporaryPath = `${this.filePath}.tmp`;
		this.pending = this.pending
			.then(() => fs.promises.mkdir(path.dirname(this.filePath), { recursive: true }))
			.then(() => fs.promises.writeFile(temporaryPath, snapshot, 'utf8'))
			.then(() => fs.promises.rename(temporaryPath, this.filePath))
			.catch(error => console.error(`Failed to save voice sessions: ${error.message}`));
		return this.pending;
	}
}

function formatDuration(milliseconds) {
	const totalMinutes = Math.max(0, Math.floor(milliseconds / 60000));
	const days = Math.floor(totalMinutes / 1440);
	const hours = Math.floor((totalMinutes % 1440) / 60);
	const minutes = totalMinutes % 60;

	if (days) return `${days}d ${hours}h`;
	if (hours) return `${hours}h ${minutes}m`;
	return `${minutes}m`;
}

module.exports = { VoiceSessions, formatDuration };
