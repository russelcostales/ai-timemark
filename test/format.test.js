'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fmt = require('../src/renderer/format');

test('duration', () => {
  assert.equal(fmt.duration(0), '0m');
  assert.equal(fmt.duration(0.3), '<1m');
  assert.equal(fmt.duration(45), '45m');
  assert.equal(fmt.duration(60), '1h');
  assert.equal(fmt.duration(90.4), '1h 30m');
});

test('clock', () => {
  assert.equal(fmt.clock('00:05:00'), '12:05am');
  assert.equal(fmt.clock('09:30:12'), '9:30am');
  assert.equal(fmt.clock('13:00:00'), '1:00pm');
});

test('weeks start on Monday', () => {
  assert.equal(fmt.weekStart('2026-12-07'), '2026-12-07'); // Monday
  assert.equal(fmt.weekStart('2026-12-13'), '2026-12-07'); // Sunday
  assert.equal(fmt.addDays('2026-12-28', 7), '2027-01-04');
});

test('week range labels', () => {
  assert.equal(fmt.weekRange('2026-12-07'), '7 – 13 Dec 2026');
  assert.equal(fmt.weekRange('2026-11-30'), '30 Nov – 6 Dec 2026');
  assert.equal(fmt.weekRange('2026-12-28'), '28 Dec 2026 – 3 Jan 2027');
});

test('layoutDay puts overlapping blocks in lanes and separate blocks alone', () => {
  const s = (start, minutes) => ({ start, minutes });
  const blocks = fmt.layoutDay([s('09:00:00', 60), s('09:30:00', 60), s('12:00:00', 30)], 60, 20);
  const [a, b, c] = blocks;
  assert.deepEqual([a.lane, a.lanes, b.lane, b.lanes], [0, 2, 1, 2]);
  assert.deepEqual([c.lane, c.lanes, c.span], [0, 1, 1]);
  assert.equal(a.top, 540);
  assert.equal(a.height, 60);
});

test('layoutDay gives tiny blocks the minimum height and clips at midnight', () => {
  const [tiny] = fmt.layoutDay([{ start: '10:00:00', minutes: 0.2 }], 60, 22);
  assert.equal(tiny.height, 22);
  const [late] = fmt.layoutDay([{ start: '23:30:00', minutes: 60 }], 60, 22);
  assert.equal(late.top + late.height, 24 * 60);
});

test('a one-minute entry does not take a lane from the next entry', () => {
  const s = (start, minutes) => ({ start, minutes });
  const blocks = fmt.layoutDay([s('09:00:00', 90), s('10:00:00', 80), s('10:40:00', 1), s('11:00:00', 75)], 64, 24);
  assert.deepEqual(blocks.map((b) => [b.lane, b.lanes]), [[0, 2], [1, 2], [0, 2], [0, 2]]);
});

test('a block widens into free lanes to its right', () => {
  const s = (start, minutes) => ({ start, minutes });
  // b and c overlap a, but not each other: both take lane 1
  const [a, b, c] = fmt.layoutDay([s('09:00:00', 180), s('09:00:00', 30), s('10:00:00', 30)], 60, 20);
  assert.deepEqual([a.lane, b.lane, c.lane, a.lanes], [0, 1, 1, 2]);
  // d needs a third lane while it overlaps a and e; f after them spans the free lanes
  const blocks = fmt.layoutDay([s('09:00:00', 60), s('09:00:00', 60), s('09:30:00', 60), s('10:00:00', 30)], 60, 20);
  assert.deepEqual(blocks.map((x) => [x.lane, x.span]), [[0, 1], [1, 1], [2, 1], [0, 2]]);
});

test('elapsed counts overlapping time once; logged sums every session', () => {
  const s = (start, minutes, date = '2026-12-07') => ({ date, start, minutes });
  const day = [s('09:00:00', 60), s('09:30:00', 60), s('09:45:00', 10), s('12:00:00', 30)];
  assert.equal(fmt.elapsed(day), 120);
  assert.equal(fmt.logged(day), 160);
  assert.equal(fmt.elapsed([]), 0);
});

test('elapsed merges a session past midnight with one on the next day', () => {
  const s = (date, start, minutes) => ({ date, start, minutes });
  assert.equal(fmt.elapsed([s('2026-12-07', '23:30:00', 60), s('2026-12-08', '00:00:00', 60)]), 90);
});

test('the current week follows a rollover into a new week; other weeks stay', () => {
  assert.equal(fmt.rolloverWeek('2026-12-07', '2026-12-13', '2026-12-14'), '2026-12-14');
  assert.equal(fmt.rolloverWeek('2026-12-07', '2026-12-08', '2026-12-09'), '2026-12-07');
  assert.equal(fmt.rolloverWeek('2026-11-30', '2026-12-13', '2026-12-14'), '2026-11-30');
});
