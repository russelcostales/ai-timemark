'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseLine, parseChunk } = require('../src/core/parser');

test('parses a line with a note', () => {
  const entry = parseLine('2026-12-07 09:12:03 09:40:11 28.1 61.4 shop button sizing #12');
  assert.deepEqual(entry, {
    date: '2026-12-07',
    start: '09:12:03',
    end: '09:40:11',
    minutes: 28.1,
    note: 'shop button sizing #12',
    startedAt: '2026-12-07T09:12:03',
    endedAt: '2026-12-07T09:40:11',
  });
});

test('skips a line without a note', () => {
  assert.equal(parseLine('2026-12-07 18:30:49 18:34:43 3.9 3.9'), null);
});

test('keeps a note that starts with a number or looks like a time', () => {
  assert.equal(parseLine('2026-12-07 09:00:00 09:10:00 10.0 10.0 12:00 sync, 3 fixes').note, '12:00 sync, 3 fixes');
});

test('skips malformed lines', () => {
  assert.equal(parseLine('garbage line with enough fields here'), null);
  assert.equal(parseLine('2026-12-07 9:00 09:10:00 10.0 10.0 note'), null);
});

test('a response past midnight ends on the next day', () => {
  const entry = parseLine('2026-12-31 23:50:00 00:20:00 30.0 30.0 year end');
  assert.equal(entry.date, '2026-12-31');
  assert.equal(entry.endedAt, '2027-01-01T00:20:00');
});

test('parseChunk leaves a partial last line unconsumed', () => {
  const text = '2026-12-07 09:00:00 09:10:00 10.0 10.0 a\n2026-12-07 18:30:49 18:34:43 3.9 3.9\n2026-12-07 10:00';
  const result = parseChunk(Buffer.from(text));
  assert.equal(result.entries.length, 1);
  assert.equal(result.skipped, 1);
  assert.equal(result.consumed, text.lastIndexOf('\n') + 1);
});

test('parseChunk counts bytes, not characters, for UTF-8 notes', () => {
  const text = '2026-12-07 09:00:00 09:10:00 10.0 10.0 kit sizing — #12\n';
  const result = parseChunk(Buffer.from(text));
  assert.equal(result.entries[0].note, 'kit sizing — #12');
  assert.equal(result.consumed, Buffer.byteLength(text));
});

test('parseChunk handles CRLF line endings', () => {
  const result = parseChunk(Buffer.from('2026-12-07 09:00:00 09:10:00 10.0 10.0 a\r\n'));
  assert.equal(result.entries[0].note, 'a');
});
