'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { SOP_FILES, existingSopFiles, exportSop } = require('../src/core/sop');

test('exports the SOP and its script, and reports files already there', () => {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'timemark-sop-'));
  assert.deepEqual(existingSopFiles(target), []);
  exportSop(target);
  assert.deepEqual(existingSopFiles(target), SOP_FILES);
  assert.match(fs.readFileSync(path.join(target, 'time-marking.md'), 'utf8'), /^# TIME MARKING/);
});
