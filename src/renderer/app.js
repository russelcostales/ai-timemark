'use strict';

/* global fmt, applyIcons */

const api = window.timemark;
const HOUR_PX = 64;
const MIN_BLOCK_PX = 24;
const COMPACT_PX = 44;
const TINY_PX = 20;
const RUN_GAP_MIN = 5; // sessions this close together draw as one run
const TOOLTIP_ROWS = 12;
const PALETTE = ['#8b5cf6', '#3b82f6', '#ec4899', '#14b8a6', '#f59e0b', '#22c55e', '#f97316', '#06b6d4'];

const $ = (id) => document.getElementById(id);

const state = {
  view: 'timesheet',
  mode: load('mode', 'calendar'),
  totals: load('totals', 'elapsed'), // elapsed: overlaps count once; logged: every session summed
  hidden: new Set(load('hidden', [])),
  week: fmt.weekStart(today()),
  projects: [],
  sessions: [],
  allSessions: [], // every stored session, for the projects page totals
  scrolledWeek: null,
};

// ---------- small helpers ----------

function today() {
  return fmt.isoDate(new Date());
}

// localStorage only remembers view choices; the database holds the data.
function load(key, fallback) {
  try {
    const value = localStorage.getItem(`timemark.${key}`);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(`timemark.${key}`, JSON.stringify(value));
  } catch {
    // storage unavailable: the choice just isn't remembered
  }
}

function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// The page's CSP blocks inline style attributes, so styles are set through
// the CSSOM, which it allows.
function el(html, style = {}) {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  const node = template.content.firstElementChild;
  for (const [prop, value] of Object.entries(style)) node.style.setProperty(prop, value);
  return node;
}

let toastTimer;
function toast(message) {
  const node = $('toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 3200);
}

function visibleSessions() {
  return state.sessions.filter((s) => !state.hidden.has(s.projectId));
}

function sum(sessions) {
  return state.totals === 'logged' ? fmt.logged(sessions) : fmt.elapsed(sessions);
}

// ---------- data ----------

async function refresh() {
  const to = fmt.addDays(state.week, 6);
  const [projects, sessions, allSessions] = await Promise.all([
    api.listProjects(),
    api.sessions(state.week, to),
    state.view === 'projects' ? api.sessions('0000-01-01', '9999-12-31') : [],
  ]);
  state.projects = projects;
  state.sessions = sessions;
  state.allSessions = allSessions;
  render();
}

// ---------- rendering ----------

function render() {
  renderNav();
  renderSidebar();
  if (state.view === 'timesheet') renderTimesheet();
  else if ($('project-table').contains(document.activeElement)) state.projectsStale = true; // keep an edit in progress
  else renderProjects();
  applyIcons();
}

function renderNav() {
  for (const item of document.querySelectorAll('.nav-item[data-view]')) {
    item.classList.toggle('active', item.dataset.view === state.view);
  }
  $('view-timesheet').hidden = state.view !== 'timesheet';
  $('view-projects').hidden = state.view !== 'projects';
  $('crumb-view').textContent = state.view === 'timesheet' ? 'Timesheet' : 'Projects';
  const crumbIcon = $('crumb-icon');
  crumbIcon.dataset.icon = state.view === 'timesheet' ? 'calendar' : 'folder';
  crumbIcon.innerHTML = '';
  $('crumb-detail').textContent = state.view === 'timesheet' ? weekTitle() : `${state.projects.length} watched`;
}

function weekTitle() {
  const current = fmt.weekStart(today());
  if (state.week === current) return 'This week';
  if (state.week === fmt.addDays(current, -7)) return 'Last week';
  if (state.week === fmt.addDays(current, 7)) return 'Next week';
  return fmt.weekRange(state.week);
}

function renderSidebar() {
  const list = $('side-projects');
  list.innerHTML = '';
  if (!state.projects.length) {
    list.append(el('<div class="side-hint">No projects yet</div>'));
  }
  for (const project of state.projects) {
    const off = state.hidden.has(project.id);
    const minutes = sum(state.sessions.filter((s) => s.projectId === project.id));
    const row = el(`
      <button class="side-project${off ? ' off' : ''}" title="${off ? 'Show' : 'Hide'} ${esc(project.name)} in the timesheet">
        <span class="dot"></span>
        <span class="name">${esc(project.name)}</span>
        <span class="time">${fmt.duration(minutes)}</span>
        <span class="vis" data-icon="${off ? 'eye-off' : 'eye'}"></span>
      </button>`, { '--c': project.color });
    row.addEventListener('click', () => {
      if (off) state.hidden.delete(project.id);
      else state.hidden.add(project.id);
      save('hidden', [...state.hidden]);
      render();
    });
    list.append(row);
  }

  const live = $('live');
  const problems = state.projects.filter((p) => p.status.state !== 'watching');
  live.classList.toggle('ok', state.projects.length > 0 && !problems.length);
  live.classList.toggle('warn', problems.length > 0);
  live.querySelector('.live-text').textContent = !state.projects.length
    ? 'No logs yet'
    : problems.length
      ? `${problems.length} log${problems.length > 1 ? 's' : ''} not found`
      : `Live · watching ${state.projects.length} log${state.projects.length > 1 ? 's' : ''}`;
}

function renderTimesheet() {
  const empty = !state.projects.length;
  $('empty').hidden = !empty;
  $('this-week').textContent = weekTitle();
  for (const seg of document.querySelectorAll('.seg')) seg.classList.toggle('active', seg.dataset.mode === state.mode);
  for (const opt of document.querySelectorAll('.totals-opt')) opt.classList.toggle('active', opt.dataset.totals === state.totals);
  $('calendar').hidden = state.mode !== 'calendar';
  $('list').hidden = state.mode !== 'list';

  const sessions = visibleSessions();
  $('week-total').textContent = fmt.duration(sum(sessions));
  const days = Array.from({ length: 7 }, (_, i) => fmt.addDays(state.week, i));
  const byDay = new Map(days.map((d) => [d, sessions.filter((s) => s.date === d)]));

  if (state.mode === 'calendar') renderCalendar(days, byDay);
  else renderList(days, byDay);
}

function renderCalendar(days, byDay) {
  const now = today();
  const heads = $('day-heads');
  heads.innerHTML = '<div></div>';
  for (const day of days) {
    const label = fmt.dayLabel(day);
    heads.append(el(`
      <div class="day-head${day === now ? ' today' : ''}">
        <div class="d-name">${label.day}</div>
        <div class="d-row"><span class="d-date">${label.date}</span><span class="d-total">${fmt.duration(sum(byDay.get(day)))}</span></div>
      </div>`));
  }

  const grid = $('grid');
  grid.innerHTML = '';
  const hours = el('<div class="hours"></div>');
  const lines = el('<div class="hour-lines"></div>');
  for (let h = 0; h <= 24; h += 1) {
    const top = `${h * HOUR_PX + 8}px`;
    lines.append(el('<div class="hour-line"></div>', { top }));
    if (h > 0 && h < 24) hours.append(el(`<div class="hour-label">${h}:00</div>`, { top }));
  }
  grid.append(hours, lines);

  for (const day of days) {
    const col = el(`<div class="day-col${day === now ? ' today' : ''}" data-day="${day}"></div>`);
    const runs = fmt.groupRuns(byDay.get(day), RUN_GAP_MIN);
    for (const block of fmt.layoutDay(runs, HOUR_PX, MIN_BLOCK_PX)) col.append(blockNode(block));
    grid.append(col);
  }
  placeNowLine();

  // scroll each newly shown week to its first entry, or to 8:00
  if (state.scrolledWeek !== state.week) {
    state.scrolledWeek = state.week;
    const starts = [...byDay.values()].flat().map((s) => fmt.minutesOfDay(s.start) / 60);
    const first = starts.length ? Math.min(...starts) : 8;
    $('grid-scroll').scrollTop = Math.max(0, (Math.min(first, 8) - 0.5) * HOUR_PX);
  }
}

function blockNode({ session, top, height, lane, lanes, span }) {
  const compact = height < COMPACT_PX;
  const tiny = height < TINY_PX; // too short for text: the bar alone, details on hover
  const lane100 = 100 / lanes;
  const count = session.entries.length;
  const more = count > 1 ? `<span class="b-count">+${count - 1}</span>` : '';
  const responses = count > 1 ? ` · ${count} responses` : '';
  const node = el(`
    <div class="block${compact ? ' compact' : ''}${tiny ? ' tiny' : ''}">
      <div class="b-top"><span class="b-note">${esc(session.note)}</span>${more}<span class="b-dur">${fmt.duration(sum(session.entries))}</span></div>
      <div class="b-meta">${esc(session.project)} · ${fmt.clock(session.start)} – ${fmt.clock(session.end)}${responses}</div>
    </div>`, {
    '--c': session.color,
    top: `${top + 8}px`,
    height: `${height - 2}px`,
    left: `calc(${lane * lane100}% + 1px)`,
    width: `calc(${span * lane100}% - 2px)`,
  });
  node.addEventListener('mouseenter', (event) => showTooltip(session, event));
  node.addEventListener('mousemove', moveTooltip);
  node.addEventListener('mouseleave', hideTooltip);
  return node;
}

function placeNowLine() {
  for (const old of document.querySelectorAll('.now-line')) old.remove();
  const col = document.querySelector(`.day-col[data-day="${today()}"]`);
  if (!col) return;
  const now = new Date();
  const top = ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_PX + 8;
  col.append(el('<div class="now-line"></div>', { top: `${top}px` }));
}

function renderList(days, byDay) {
  const list = $('list');
  list.innerHTML = '';
  const withEntries = days.filter((d) => byDay.get(d).length).reverse();
  if (!withEntries.length) {
    list.append(el('<div class="list-empty">No entries this week.</div>'));
    return;
  }
  for (const day of withEntries) {
    const sessions = [...byDay.get(day)].reverse();
    const label = fmt.dayLabel(day);
    const group = el(`
      <div class="list-day">
        <div class="list-day-head"><strong>${label.day}, ${label.date}</strong><span>${fmt.duration(sum(sessions))}</span></div>
      </div>`);
    for (const s of sessions) {
      const row = el(`
        <div class="list-row">
          <span class="bar"></span>
          <span class="note">${esc(s.note)}</span>
          <span class="chip"><span class="dot"></span>${esc(s.project)}</span>
          <span class="range">${fmt.clock(s.start)} – ${fmt.clock(s.end)}</span>
          <span class="dur">${fmt.duration(s.minutes)}</span>
        </div>`, { '--c': s.color });
      row.addEventListener('mouseenter', (event) => showTooltip(s, event));
      row.addEventListener('mousemove', moveTooltip);
      row.addEventListener('mouseleave', hideTooltip);
      group.append(row);
    }
    list.append(group);
  }
}

function lastEntryLabel(iso) {
  if (!iso) return '—';
  const date = iso.slice(0, 10);
  if (date === today()) return `Today ${fmt.clock(iso.slice(11))}`;
  const label = fmt.dayLabel(date);
  return `${label.day} ${label.date}`;
}

function renderProjects() {
  const table = $('project-table');
  table.innerHTML = '';
  table.append(el(`
    <div class="p-row head">
      <span></span><span>Name</span><span>Folder</span><span>Status</span><span>Entries</span><span>${state.totals === 'logged' ? 'Logged' : 'Elapsed'}</span><span></span>
    </div>`));
  if (!state.projects.length) {
    table.append(el('<div class="table-empty">Add a folder that holds a time.log to start tracking.</div>'));
    return;
  }
  for (const project of state.projects) {
    const { state: status, message } = project.status;
    const statusText = status === 'watching' ? 'Watching' : status === 'missing' ? 'Log not found' : 'Error';
    const row = el(`
      <div class="p-row">
        <button class="swatch" title="Change color"></button>
        <input class="p-name" value="${esc(project.name)}" spellcheck="false">
        <button class="p-folder" title="${esc(project.logPath)}"><span>&lrm;${esc(project.folder)}&lrm;</span><span data-icon="external"></span></button>
        <span class="status ${status}" title="${esc(message || project.logPath)}">${statusText}</span>
        <span class="num">${project.entries}</span>
        <span class="num">${fmt.duration(sum(state.allSessions.filter((s) => s.projectId === project.id)))}</span>
        <span class="p-actions"><button class="icon-btn danger" title="Remove project"><span data-icon="trash"></span></button></span>
      </div>`);
    row.querySelector('.swatch').style.setProperty('--c', project.color);
    row.querySelector('.swatch').addEventListener('click', (event) => openPalette(project, event.currentTarget));
    const name = row.querySelector('.p-name');
    name.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') name.blur();
      if (event.key === 'Escape') { name.value = project.name; name.blur(); }
    });
    name.addEventListener('blur', async () => {
      const value = name.value.trim();
      if (!value) name.value = project.name;
      else if (value !== project.name) await api.updateProject(project.id, { name: value });
      else if (!state.projectsStale) return;
      // a live update skipped while editing is applied now
      state.projectsStale = false;
      await refresh();
    });
    row.querySelector('.p-folder').addEventListener('click', () => api.revealProject(project.id));
    row.querySelector('.danger').addEventListener('click', async () => {
      if (await api.removeProject(project.id)) {
        state.hidden.delete(project.id);
        save('hidden', [...state.hidden]);
        await refresh();
      }
    });
    table.append(row);
  }
}

// ---------- overlays ----------

function showTooltip(session, event) {
  const label = fmt.dayLabel(session.date);
  const entries = session.entries || [session];
  const tip = $('tooltip');
  const when = `${label.day} ${label.date} · ${fmt.clock(session.start)} – ${fmt.clock(session.end)} · ${fmt.duration(sum(entries))}`;
  if (entries.length === 1) {
    tip.innerHTML = `
      <div class="t-note">${esc(session.note)}</div>
      <div class="t-meta">
        <span class="chip"><span class="dot"></span>${esc(session.project)}</span>
        <span>${when}</span>
      </div>`;
  } else {
    // a run: newest first, like the list view
    const shown = [...entries].reverse().slice(0, TOOLTIP_ROWS);
    const hidden = entries.length - shown.length;
    tip.innerHTML = `
      <div class="t-meta">
        <span class="chip"><span class="dot"></span>${esc(session.project)}</span>
        <span>${when} · ${entries.length} responses</span>
      </div>
      <div class="t-runs">
        ${shown.map((e) => `<div class="t-run"><span class="t-time">${fmt.clock(e.start)}</span><span class="t-run-note">${esc(e.note)}</span><span class="t-dur">${fmt.duration(e.minutes)}</span></div>`).join('')}
        ${hidden ? `<div class="t-more">${hidden} earlier</div>` : ''}
      </div>`;
  }
  const chip = tip.querySelector('.chip');
  chip.style.setProperty('--c', session.color);
  chip.style.alignSelf = 'flex-start';
  tip.hidden = false;
  moveTooltip(event);
}

function moveTooltip(event) {
  const tip = $('tooltip');
  const pad = 14;
  const { width, height } = tip.getBoundingClientRect();
  let x = event.clientX + pad;
  let y = event.clientY + pad;
  if (x + width > window.innerWidth - 8) x = event.clientX - width - pad;
  if (y + height > window.innerHeight - 8) y = event.clientY - height - pad;
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
}

function hideTooltip() {
  $('tooltip').hidden = true;
}

function openPalette(project, anchor) {
  const popover = $('palette');
  popover.innerHTML = '';
  for (const color of PALETTE) {
    const swatch = el(`<button class="swatch" title="${color}"></button>`, { '--c': color });
    swatch.addEventListener('click', async () => {
      popover.hidden = true;
      await api.updateProject(project.id, { color });
      await refresh();
    });
    popover.append(swatch);
  }
  const rect = anchor.getBoundingClientRect();
  popover.style.left = `${rect.left}px`;
  popover.style.top = `${rect.bottom + 8}px`;
  popover.hidden = false;
}

document.addEventListener('mousedown', (event) => {
  const popover = $('palette');
  if (!popover.hidden && !popover.contains(event.target) && !event.target.classList.contains('swatch')) popover.hidden = true;
});

// ---------- actions ----------

async function addProject() {
  const result = await api.addProject();
  if (!result) return;
  if (result.error) { toast(result.error); return; }
  toast(`Watching ${result.name}`);
  await refresh();
}

async function downloadSop() {
  const result = await api.downloadSop();
  if (result) toast('SOP saved. Add it to your SOP index to start logging.');
}

function goWeek(week) {
  state.week = week;
  refresh();
}

function bind() {
  document.body.classList.add(`platform-${api.platform}`);
  for (const item of document.querySelectorAll('.nav-item[data-view]')) {
    item.addEventListener('click', () => { state.view = item.dataset.view; refresh(); });
  }
  for (const seg of document.querySelectorAll('.seg')) {
    seg.addEventListener('click', () => {
      state.mode = seg.dataset.mode;
      save('mode', state.mode);
      state.scrolledWeek = null;
      render();
    });
  }
  for (const opt of document.querySelectorAll('.totals-opt')) {
    opt.addEventListener('click', () => {
      state.totals = opt.dataset.totals;
      save('totals', state.totals);
      render();
    });
  }
  for (const button of document.querySelectorAll('[data-action="add-project"]')) button.addEventListener('click', addProject);
  for (const button of document.querySelectorAll('[data-action="download-sop"]')) button.addEventListener('click', downloadSop);
  $('side-add').addEventListener('click', addProject);
  $('download-sop').addEventListener('click', downloadSop);
  $('prev-week').addEventListener('click', () => goWeek(fmt.addDays(state.week, -7)));
  $('next-week').addEventListener('click', () => goWeek(fmt.addDays(state.week, 7)));
  $('this-week').addEventListener('click', () => goWeek(fmt.weekStart(today())));
  document.addEventListener('keydown', (event) => {
    if (event.target.tagName === 'INPUT') return;
    if (event.key === 'ArrowLeft') goWeek(fmt.addDays(state.week, -7));
    if (event.key === 'ArrowRight') goWeek(fmt.addDays(state.week, 7));
    if (event.key.toLowerCase() === 't') goWeek(fmt.weekStart(today()));
  });

  api.onChange(refresh);
  // keep the now line moving, and roll over to a new day while left open
  let day = today();
  setInterval(() => {
    if (today() !== day) {
      state.week = fmt.rolloverWeek(state.week, day, today());
      day = today();
      refresh();
    } else if (state.view === 'timesheet') placeNowLine();
  }, 30000);
}

bind();
refresh();
