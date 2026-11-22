// Shared setup helpers for the module unit tests.
// Every test file sets DB_FILE=':memory:' before importing this, so the real mindmap.db is never touched.
import { db, prefsFor } from '../src/db.js';
import * as T from '../src/lib/time.js';

let count = 0;

export function createUser(prefs = {}) {
  count++;
  const id = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run('Test', `user${count}-${Date.now()}@test.io`, 'x').lastInsertRowid;
  prefsFor(id);
  for (const [key, value] of Object.entries(prefs)) {
    db.prepare(`UPDATE user_preferences SET ${key} = ? WHERE user_id = ?`).run(value, id);
  }
  return id;
}

export function addClass(uid, date, start, end, { code = 'CSE 101', recurring = 'weekly' } = {}) {
  return db.prepare('INSERT INTO classes (user_id, course_code, day, start_time, end_time, recurring) VALUES (?, ?, ?, ?, ?, ?)')
    .run(uid, code, T.weekday(date), start, end, recurring).lastInsertRowid;
}

export function addActivity(uid, date, start, end, { title = 'Workshop', status = 'registered' } = {}) {
  return db.prepare('INSERT INTO activities (user_id, title, event_date, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, ?)')
    .run(uid, title, date, start, end, status).lastInsertRowid;
}

export function addTask(uid, date, start, end, { title = 'Study', status = 'pending' } = {}) {
  return db.prepare('INSERT INTO tasks (user_id, title, scheduled_start, scheduled_end, status) VALUES (?, ?, ?, ?, ?)')
    .run(uid, title, `${date}T${start}`, `${date}T${end}`, status).lastInsertRowid;
}

export function deleteUser(uid) {
  for (const table of ['tasks', 'classes', 'activities', 'user_preferences']) {
    db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(uid);
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(uid);
}

// A date n days from today (n ≥ 1 keeps us clear of "now" trimming today's window).
export const dayAhead = (n) => T.addDays(T.today(), n);
export const block = (date, s, e) => ({ date, start: `${date}T${s}`, end: `${date}T${e}` });
export const times = (slots) => slots.map((s) => [s.start.slice(11), s.end.slice(11)]);
export const overlaps = (a, b) => a.start < b.end && b.start < a.end;
