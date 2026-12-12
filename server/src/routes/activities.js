import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import * as T from '../lib/time.js';
import { busyBlocks, httpError } from '../lib/scheduler.js';

export const activities = Router();
activities.use(requireAuth);

export const CATEGORIES = ['Club activity', 'Competition', 'Workshop', 'Seminar', 'Hackathon', 'Volunteer work', 'Sports', 'Cultural event', 'Career fair', 'Other'];
const STATUSES = ['interested', 'registered', 'upcoming', 'completed', 'cancelled'];
const FIELDS = ['title', 'category', 'description', 'registration_deadline', 'event_date', 'start_time', 'end_time', 'location', 'priority', 'status', 'notes'];

function validate(a) {
  if (!String(a.title || '').trim()) return 'Give the activity a title';
  if (a.category && !CATEGORIES.includes(a.category)) return 'Unknown category';
  if (a.status && !STATUSES.includes(a.status)) return 'Unknown status';
  if ((a.start_time && !a.end_time) || (!a.start_time && a.end_time)) return 'Add both a start and an end time';
  if (a.start_time && a.end_time && a.start_time >= a.end_time) return 'The activity must end after it starts';
  if ((a.start_time || a.end_time) && !a.event_date) return 'Add the event date';
  return null;
}

// Report overlaps so the UI can warn right after saving.
function clashesFor(userId, a) {
  if (!a.event_date || !a.start_time || a.status === 'cancelled') return [];
  const start = T.dt(a.event_date, a.start_time);
  const end = T.dt(a.event_date, a.end_time);
  return busyBlocks(userId, a.event_date, a.event_date, { includeCompleted: false })
    .filter((b) => !(b.kind === 'activity' && b.id === a.id) && b.start < end && b.end > start)
    .map((b) => ({ ...b, overlapMinutes: T.minutesBetween(b.start > start ? b.start : start, b.end < end ? b.end : end) }));
}

activities.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM activities WHERE user_id = ? ORDER BY COALESCE(event_date, registration_deadline, \'9999\')').all(req.userId);
  res.json({ activities: rows, categories: CATEGORIES });
});

activities.post('/', (req, res) => {
  const b = { category: 'Other', priority: 'medium', status: 'interested', ...req.body };
  const err = validate(b);
  if (err) return res.status(400).json({ error: err });
  const id = db.prepare(`INSERT INTO activities (user_id, ${FIELDS.join(', ')}) VALUES (?, ${FIELDS.map(() => '?').join(', ')})`)
    .run(req.userId, ...FIELDS.map((f) => (f === 'title' ? b.title.trim() : b[f] || null))).lastInsertRowid;
  const a = db.prepare('SELECT * FROM activities WHERE id = ?').get(id);
  res.json({ activity: a, conflicts: clashesFor(req.userId, a) });
});

activities.put('/:id', (req, res) => {
  const cur = db.prepare('SELECT * FROM activities WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!cur) throw httpError(404, 'Activity not found');
  const next = { ...cur, ...req.body };
  const err = validate(next);
  if (err) return res.status(400).json({ error: err });
  const completedAt = next.status === 'completed' ? cur.completed_at || T.today() : null;
  db.prepare(`UPDATE activities SET ${FIELDS.map((f) => `${f}=?`).join(', ')}, completed_at=? WHERE id=?`)
    .run(...FIELDS.map((f) => next[f] ?? null), completedAt, cur.id);
  const a = db.prepare('SELECT * FROM activities WHERE id = ?').get(cur.id);
  res.json({ activity: a, conflicts: clashesFor(req.userId, a) });
});

activities.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM activities WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
  res.json({ ok: true });
});
