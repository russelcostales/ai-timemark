'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { defaultProjectName } = require('../src/core/projects');
const { nextColor, PALETTE } = require('../src/core/palette');

test('a SOP folder is named after its parent', () => {
  assert.equal(defaultProjectName(path.join('work', 'game', 'agent-sop')), 'game');
  assert.equal(defaultProjectName(path.join('work', 'game', 'sop')), 'game');
  assert.equal(defaultProjectName(path.join('work', 'Site', 'sops')), 'Site');
  assert.equal(defaultProjectName(path.join('work', 'Logs')), 'Logs');
  assert.equal(defaultProjectName(path.join('work', 'desktop')), 'desktop');
});

test('new projects take the first unused color', () => {
  assert.equal(nextColor([]), PALETTE[0]);
  assert.equal(nextColor([PALETTE[0]]), PALETTE[1]);
  assert.equal(nextColor(PALETTE), PALETTE[0]);
});
