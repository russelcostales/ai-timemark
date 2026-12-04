'use strict';

// Project colors, picked in order for new projects.
const PALETTE = ['#8b5cf6', '#3b82f6', '#ec4899', '#14b8a6', '#f59e0b', '#22c55e', '#f97316', '#06b6d4'];

function nextColor(used) {
  return PALETTE.find((color) => !used.includes(color)) || PALETTE[used.length % PALETTE.length];
}

module.exports = { PALETTE, nextColor };
