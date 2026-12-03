'use strict';

// Watches each project's log and ingests complete new lines into the store.
// Polling (fs.watchFile) is used over fs.watch because logs are often written
// from a VM or a network share, where native change events do not fire.

const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { parseChunk } = require('./parser');

const POLL_MS = 1000;

function readRange(file, from, to) {
  const buffer = Buffer.alloc(to - from);
  const fd = fs.openSync(file, 'r');
  try {
    fs.readSync(fd, buffer, 0, buffer.length, from);
  } finally {
    fs.closeSync(fd);
  }
  return buffer;
}

class LogWatcher extends EventEmitter {
  constructor(store, { pollMs = POLL_MS } = {}) {
    super();
    this.store = store;
    this.pollMs = pollMs;
    this.watched = new Map(); // project id -> log path
    this.status = new Map(); // project id -> { state, message }
  }

  static logPath(project) {
    return path.join(project.folder, project.logFile);
  }

  start() {
    for (const project of this.store.listProjects()) this.watch(project);
  }

  watch(project) {
    const file = LogWatcher.logPath(project);
    this.watched.set(project.id, file);
    fs.watchFile(file, { interval: this.pollMs }, () => this.sync(project.id));
    this.sync(project.id);
  }

  unwatch(projectId) {
    const file = this.watched.get(projectId);
    if (file) fs.unwatchFile(file);
    this.watched.delete(projectId);
    this.status.delete(projectId);
  }

  stop() {
    for (const id of [...this.watched.keys()]) this.unwatch(id);
  }

  setStatus(projectId, state, message = '') {
    const previous = this.status.get(projectId);
    if (previous && previous.state === state && previous.message === message) return;
    this.status.set(projectId, { state, message });
    this.emit('status', projectId);
  }

  // Reads anything new in the project's log. Returns the number of new sessions.
  sync(projectId) {
    const project = this.store.getProject(projectId);
    if (!project) return 0;
    const file = LogWatcher.logPath(project);
    try {
      const { size } = fs.statSync(file);
      // a log smaller than what was read was replaced or truncated: read it
      // again from the start; stored sessions are kept and duplicates ignored
      const offset = size < project.logOffset ? 0 : project.logOffset;
      let added = 0;
      if (size > offset) {
        const { entries, consumed } = parseChunk(readRange(file, offset, size));
        added = this.store.addSessions(projectId, entries);
        this.store.setOffset(projectId, offset + consumed);
      } else if (offset !== project.logOffset) {
        this.store.setOffset(projectId, offset);
      }
      this.setStatus(projectId, 'watching');
      if (added > 0) this.emit('change', projectId, added);
      return added;
    } catch (error) {
      if (error.code === 'ENOENT') this.setStatus(projectId, 'missing', `${project.logFile} not found`);
      else this.setStatus(projectId, 'error', error.message);
      return 0;
    }
  }
}

module.exports = { LogWatcher };
