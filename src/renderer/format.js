'use strict';

// Pure date, duration and layout helpers. Loaded by the renderer as a script
// and by the tests through require.
(function expose(root) {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  // Minutes as "1h 30m", "45m", "2h", or "<1m" for a sliver of a minute.
  function duration(minutes) {
    if (minutes > 0 && minutes < 0.5) return '<1m';
    const total = Math.round(minutes);
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (!h) return `${m}m`;
    return m ? `${h}h ${m}m` : `${h}h`;
  }

  // "09:05:00" -> "9:05am"
  function clock(time) {
    const [h, m] = time.split(':').map(Number);
    const suffix = h < 12 ? 'am' : 'pm';
    return `${h % 12 || 12}:${String(m).padStart(2, '0')}${suffix}`;
  }

  function isoDate(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function parseDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(iso, days) {
    const date = parseDate(iso);
    date.setDate(date.getDate() + days);
    return isoDate(date);
  }

  // Monday of the week holding the date.
  function weekStart(iso) {
    const offset = (parseDate(iso).getDay() + 6) % 7;
    return addDays(iso, -offset);
  }

  function dayLabel(iso) {
    const date = parseDate(iso);
    return { day: DAYS[(date.getDay() + 6) % 7], date: `${date.getDate()} ${MONTHS[date.getMonth()]}` };
  }

  // "1 – 7 Dec 2026", "29 Dec 2026 – 4 Jan 2027"
  function weekRange(startIso) {
    const a = parseDate(startIso);
    const b = parseDate(addDays(startIso, 6));
    const tail = `${b.getDate()} ${MONTHS[b.getMonth()]} ${b.getFullYear()}`;
    if (a.getFullYear() !== b.getFullYear()) return `${a.getDate()} ${MONTHS[a.getMonth()]} ${a.getFullYear()} – ${tail}`;
    if (a.getMonth() !== b.getMonth()) return `${a.getDate()} ${MONTHS[a.getMonth()]} – ${tail}`;
    return `${a.getDate()} – ${tail}`;
  }

  function minutesOfDay(time) {
    const [h, m, s] = time.split(':').map(Number);
    return h * 60 + m + s / 60;
  }

  // Places one day's sessions on the grid. Sessions that overlap in time share
  // the column in lanes, and a block widens into lanes to its right that are
  // free for its whole span. Lanes use real times; the minimum height is only
  // visual, so a one-minute entry does not push its neighbours aside.
  function layoutDay(sessions, hourPx, minHeight) {
    const blocks = sessions
      .map((s) => {
        const startMin = minutesOfDay(s.start);
        const endMin = Math.min(startMin + s.minutes, 24 * 60); // past midnight is clipped
        const top = (startMin / 60) * hourPx;
        const height = Math.max(((endMin - startMin) / 60) * hourPx, minHeight);
        return { session: s, top, height, from: startMin, to: endMin };
      })
      .sort((x, y) => x.from - y.from || y.to - x.to);

    const overlaps = (a, b) => a.from < b.to && b.from < a.to;
    let cluster = [];
    let clusterEnd = -Infinity;
    const finish = () => {
      const lanes = Math.max(...cluster.map((b) => b.lane)) + 1;
      for (const b of cluster) {
        b.lanes = lanes;
        b.span = 1;
        while (b.lane + b.span < lanes
          && !cluster.some((o) => o.lane === b.lane + b.span && overlaps(o, b))) b.span += 1;
      }
    };
    for (const block of blocks) {
      if (cluster.length && block.from >= clusterEnd) {
        finish();
        cluster = [];
      }
      let lane = 0;
      while (cluster.some((o) => o.lane === lane && overlaps(o, block))) lane += 1;
      block.lane = lane;
      cluster.push(block);
      clusterEnd = Math.max(clusterEnd, block.to);
    }
    if (cluster.length) finish();

    // The minimum height must not run into the next block below in the same
    // columns: cap each block at the space before it, leaving a 2px gap.
    const across = (b) => [b.lane / b.lanes, (b.lane + b.span) / b.lanes];
    for (const block of blocks) {
      const [l, r] = across(block);
      const below = blocks.filter((o) => o.top > block.top && across(o)[0] < r && l < across(o)[1]);
      if (!below.length) continue;
      const room = Math.min(...below.map((o) => o.top)) - block.top - 2;
      block.height = Math.max(Math.min(block.height, room), 4);
    }
    return blocks;
  }

  // Joins one day's back-to-back sessions of a project into runs: a session
  // that starts within gapMinutes of the run's end extends it. Agent work is
  // many short responses; drawn one by one they stack into an unreadable pile.
  // A run keeps the first session's fields, spans first start to last end,
  // shows the latest note, and lists its sessions in `entries`.
  function groupRuns(sessions, gapMinutes) {
    const open = new Map(); // project id -> its current run
    const runs = [];
    const byStart = [...sessions].sort((a, b) => minutesOfDay(a.start) - minutesOfDay(b.start));
    for (const s of byStart) {
      const from = minutesOfDay(s.start);
      const to = from + s.minutes;
      const run = open.get(s.projectId);
      if (run && from - run.to <= gapMinutes) {
        run.entries.push(s);
        if (to > run.to) Object.assign(run, { to, end: s.end });
      } else {
        const fresh = { entries: [s], from, to, end: s.end };
        open.set(s.projectId, fresh);
        runs.push(fresh);
      }
    }
    return runs.map(({ entries, from, to, end }) => ({
      ...entries[0],
      end,
      minutes: to - from,
      note: entries[entries.length - 1].note,
      entries,
    }));
  }

  // The week to show after the day changes from `before` to `after`: a view on
  // the current week follows it into the next one; any other week stays.
  function rolloverWeek(week, before, after) {
    return week === weekStart(before) ? weekStart(after) : week;
  }

  // Clock time covered by the sessions: overlapping time counts once.
  function elapsed(sessions) {
    const spans = sessions
      .map((s) => {
        const from = Date.parse(`${s.date}T00:00:00Z`) / 60000 + minutesOfDay(s.start);
        return [from, from + s.minutes];
      })
      .sort((a, b) => a[0] - b[0]);
    let total = 0;
    let end = -Infinity;
    for (const [from, to] of spans) {
      if (to <= end) continue;
      total += to - Math.max(from, end);
      end = to;
    }
    return total;
  }

  // Time logged by the sessions: overlapping time counts once per session.
  function logged(sessions) {
    return sessions.reduce((total, s) => total + s.minutes, 0);
  }

  const api = { duration, elapsed, logged, groupRuns, rolloverWeek, clock, isoDate, addDays, weekStart, dayLabel, weekRange, minutesOfDay, layoutDay };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.fmt = api;
}(this));
