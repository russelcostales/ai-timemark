'use strict';

// Parses time.log lines written by time_mark.py:
//   date start end minutes day_total note
// The note is everything after the fifth field. Lines without a note predate
// notes and are skipped, as are malformed lines.

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}:\d{2}$/;
const NUMBER = /^\d+(\.\d+)?$/;
const NEWLINE = 0x0a;

function addDay(date) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// Returns an entry, or null for a line Timemark does not show.
function parseLine(line) {
  const fields = line.trim().split(/\s+/);
  if (fields.length < 6) return null;
  const [date, start, end, minutes] = fields;
  if (!DATE.test(date) || !TIME.test(start) || !TIME.test(end) || !NUMBER.test(minutes)) {
    return null;
  }
  // a response that runs past midnight ends on the next day
  const endDate = end < start ? addDay(date) : date;
  return {
    date,
    start,
    end,
    minutes: Number(minutes),
    note: fields.slice(5).join(' '),
    startedAt: `${date}T${start}`,
    endedAt: `${endDate}T${end}`,
  };
}

// Parses the complete lines of a chunk read from the log. A trailing partial
// line (a write still in progress) is left unconsumed for the next read.
function parseChunk(buffer) {
  const last = buffer.lastIndexOf(NEWLINE);
  if (last === -1) return { entries: [], skipped: 0, consumed: 0 };
  const lines = buffer.subarray(0, last).toString('utf8').split(/\r?\n/);
  const entries = [];
  let skipped = 0;
  for (const line of lines) {
    if (!line.trim()) continue;
    const entry = parseLine(line);
    if (entry) entries.push(entry);
    else skipped += 1;
  }
  return { entries, skipped, consumed: last + 1 };
}

module.exports = { parseLine, parseChunk };
