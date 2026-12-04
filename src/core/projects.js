'use strict';

const path = require('node:path');

// Folders that only hold SOPs take their parent's name: .../game/agent-sop -> game.
const SOP_FOLDER = /(^|[-_])sops?$/i;

function defaultProjectName(folder) {
  const base = path.basename(folder);
  return SOP_FOLDER.test(base) ? path.basename(path.dirname(folder)) : base;
}

module.exports = { defaultProjectName };
