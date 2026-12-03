'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/core/store');
const { LogWatcher } = require('../src/core/watcher');

const A = '2026-12-07 09:00:00 09:30:00 30.0 30.0 first task\n';
const B = '2026-12-07 10:00:00 10:15:00 15.0 45.0 second task\n';
const OLD = '2026-12-07 08:00:00 08:05:00 5.0 5.0\n';

function fixture(content) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'timemark-'));
  const log = path.join(folder, 'time.log');
  if (content !== undefined) fs.writeFileSync(log, content);
  const store = new Store(':memory:');
  const project = store.addProject({ name: 'p', color: '#8b5cf6', folder });
  const watcher = new LogWatcher(store, { pollMs: 20 });
  test.after(() => watcher.stop());
  return { store, project, watcher, log };
}

const all = (store) => store.sessionsBetween('2000-01-01', '2100-01-01');

test('ingests noted lines and skips lines without a note', () => {
  const { store, project, watcher } = fixture(OLD + A);
  assert.equal(watcher.sync(project.id), 1);
  assert.deepEqual(all(store).map((s) => s.note), ['first task']);
});

test('reads only new lines after the saved offset', () => {
  const { store, project, watcher, log } = fixture(A);
  watcher.sync(project.id);
  fs.appendFileSync(log, B);
  assert.equal(watcher.sync(project.id), 1);
  assert.equal(all(store).length, 2);
});

test('waits for a partial line to be completed', () => {
  const { store, project, watcher, log } = fixture(A + B.slice(0, 20));
  watcher.sync(project.id);
  assert.equal(all(store).length, 1);
  fs.appendFileSync(log, B.slice(20));
  watcher.sync(project.id);
  assert.equal(all(store).length, 2);
});

test('a lost log keeps stored sessions, and a recreated log is read from the start', () => {
  const { store, project, watcher, log } = fixture(A + B);
  watcher.sync(project.id);
  fs.unlinkSync(log);
  watcher.sync(project.id);
  assert.equal(watcher.status.get(project.id).state, 'missing');
  assert.equal(all(store).length, 2);
  fs.writeFileSync(log, A);
  watcher.sync(project.id);
  assert.equal(watcher.status.get(project.id).state, 'watching');
  assert.equal(all(store).length, 2);
  fs.appendFileSync(log, '2026-12-08 09:00:00 09:01:00 1.0 1.0 new day\n');
  watcher.sync(project.id);
  assert.equal(all(store).length, 3);
});

test('emits change when the watched log grows', async () => {
  const { project, watcher, log } = fixture(A);
  watcher.watch(project);
  const changed = new Promise((resolve) => watcher.once('change', (id, added) => resolve({ id, added })));
  fs.appendFileSync(log, B);
  assert.deepEqual(await changed, { id: project.id, added: 1 });
});
