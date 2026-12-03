'use strict';

// Copies the generic time-marking SOP and its script into a folder the user
// picks, so they can wire it into their own SOP index.

const fs = require('node:fs');
const path = require('node:path');

const SOP_DIR = path.join(__dirname, '..', '..', 'sop');
const SOP_FILES = ['time-marking.md', 'time_mark.py'];

function existingSopFiles(target) {
  return SOP_FILES.filter((name) => fs.existsSync(path.join(target, name)));
}

function exportSop(target) {
  for (const name of SOP_FILES) {
    fs.writeFileSync(path.join(target, name), fs.readFileSync(path.join(SOP_DIR, name)));
  }
  return SOP_FILES.map((name) => path.join(target, name));
}

module.exports = { SOP_FILES, existingSopFiles, exportSop };
