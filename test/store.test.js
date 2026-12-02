'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('../src/core/store');
const { parseLine } = require('../src/core/parser');

const line = (start, end, minutes, note, date = '2026-12-07') => parseLine(`${date} ${start} ${end} ${minutes} 0 ${note}`);

function fixture() {
  const store = new Store(':memory:');
  const project = store.addProject({ name: 'Game', color: '#8b5cf6', folder: '/repo/sop' });
  return { store, project };
}

test('adds and lists a project with totals', () => {
  const { store, project } = fixture();
  store.addSessions(project.id, [line('09:00:00', '09:30:00', 30, 'a'), line('10:00:00', '10:15:00', 15, 'b')]);
  const [listed] = store.listProjects();
  assert.equal(listed.name, 'Game');
  assert.equal(listed.entries, 2);
  assert.equal(listed.minutes, 45);
  assert.equal(listed.lastEntry, '2026-12-07T10:15:00');
});

test('a folder can only be added once', () => {
  const { store } = fixture();
  assert.throws(() => store.addProject({ name: 'again', color: '#000', folder: '/repo/sop' }));
});

test('re-reading the same lines adds nothing', () => {
  const { store, project } = fixture();
  const entries = [line('09:00:00', '09:30:00', 30, 'a')];
  assert.equal(store.addSessions(project.id, entries), 1);
  assert.equal(store.addSessions(project.id, entries), 0);
});

test('sessionsBetween filters by start date and joins the project', () => {
  const { store, project } = fixture();
  store.addSessions(project.id, [
    line('09:00:00', '09:30:00', 30, 'in range'),
    line('09:00:00', '09:30:00', 30, 'out of range', '2026-12-20'),
  ]);
  const rows = store.sessionsBetween('2026-12-07', '2026-12-13');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].note, 'in range');
  assert.equal(rows[0].project, 'Game');
  assert.equal(rows[0].color, '#8b5cf6');
});

test('updates name and color, and removing a project removes its sessions', () => {
  const { store, project } = fixture();
  store.addSessions(project.id, [line('09:00:00', '09:30:00', 30, 'a')]);
  assert.equal(store.updateProject(project.id, { color: '#ec4899' }).color, '#ec4899');
  assert.equal(store.updateProject(project.id, { name: 'Game' }).name, 'Game');
  store.removeProject(project.id);
  assert.equal(store.listProjects().length, 0);
  assert.equal(store.sessionsBetween('2000-01-01', '2100-01-01').length, 0);
});
