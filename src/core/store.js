'use strict';

// SQLite store for projects and the sessions read from their logs. Sessions
// are kept even if a log is later lost or truncated, so the database is the
// durable copy of every entry ever seen.

const { DatabaseSync } = require('node:sqlite');

const MIGRATIONS = [
  `CREATE TABLE projects (
     id INTEGER PRIMARY KEY,
     name TEXT NOT NULL,
     color TEXT NOT NULL,
     folder TEXT NOT NULL UNIQUE,
     log_file TEXT NOT NULL DEFAULT 'time.log',
     log_offset INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   );
   CREATE TABLE sessions (
     id INTEGER PRIMARY KEY,
     project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     date TEXT NOT NULL,
     start TEXT NOT NULL,
     end TEXT NOT NULL,
     minutes REAL NOT NULL,
     note TEXT NOT NULL,
     started_at TEXT NOT NULL,
     ended_at TEXT NOT NULL,
     UNIQUE (project_id, started_at)
   );
   CREATE INDEX sessions_by_date ON sessions (date);`,
];

class Store {
  constructor(file) {
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.migrate();
  }

  migrate() {
    const { user_version: version } = this.db.prepare('PRAGMA user_version').get();
    for (let i = version; i < MIGRATIONS.length; i += 1) {
      this.transaction(() => {
        this.db.exec(MIGRATIONS[i]);
        this.db.exec(`PRAGMA user_version = ${i + 1}`);
      });
    }
  }

  transaction(fn) {
    this.db.exec('BEGIN');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  listProjects() {
    return this.db.prepare(
      `SELECT p.id, p.name, p.color, p.folder, p.log_file AS logFile, p.log_offset AS logOffset,
              COUNT(s.id) AS entries, COALESCE(SUM(s.minutes), 0) AS minutes,
              MAX(s.ended_at) AS lastEntry
         FROM projects p LEFT JOIN sessions s ON s.project_id = p.id
        GROUP BY p.id ORDER BY p.created_at, p.id`,
    ).all().map((row) => ({ ...row }));
  }

  getProject(id) {
    return this.listProjects().find((p) => p.id === id) || null;
  }

  addProject({ name, color, folder, logFile = 'time.log' }) {
    const { lastInsertRowid } = this.db
      .prepare('INSERT INTO projects (name, color, folder, log_file) VALUES (?, ?, ?, ?)')
      .run(name, color, folder, logFile);
    return this.getProject(Number(lastInsertRowid));
  }

  updateProject(id, { name, color }) {
    this.db.prepare('UPDATE projects SET name = COALESCE(?, name), color = COALESCE(?, color) WHERE id = ?')
      .run(name ?? null, color ?? null, id);
    return this.getProject(id);
  }

  removeProject(id) {
    this.db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  }

  setOffset(id, offset) {
    this.db.prepare('UPDATE projects SET log_offset = ? WHERE id = ?').run(offset, id);
  }

  // Inserts entries not yet stored; returns how many were new.
  addSessions(projectId, entries) {
    const insert = this.db.prepare(
      `INSERT OR IGNORE INTO sessions (project_id, date, start, end, minutes, note, started_at, ended_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    return this.transaction(() => entries.reduce((added, e) => added + Number(
      insert.run(projectId, e.date, e.start, e.end, e.minutes, e.note, e.startedAt, e.endedAt).changes,
    ), 0));
  }

  // Sessions whose start date is within [from, to], both YYYY-MM-DD.
  sessionsBetween(from, to) {
    return this.db.prepare(
      `SELECT s.id, s.project_id AS projectId, p.name AS project, p.color, s.date, s.start, s.end,
              s.minutes, s.note, s.started_at AS startedAt, s.ended_at AS endedAt
         FROM sessions s JOIN projects p ON p.id = s.project_id
        WHERE s.date BETWEEN ? AND ? ORDER BY s.started_at`,
    ).all(from, to).map((row) => ({ ...row }));
  }

  close() {
    this.db.close();
  }
}

module.exports = { Store };
