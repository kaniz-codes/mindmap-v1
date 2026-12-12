// Academics: university deadlines, meetups and teachers' counseling hours.
import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import * as T from '../lib/time.js';
import {
  ACADEMIC_KINDS, DEADLINE_TYPES, academicProgress, planAcademicWork, bookOfficeHour, academicClashes, deleteAcademic, dropOpenSessions, httpError,
} from '../lib/scheduler.js';

export const router = Router();
router.use(requireAuth);

const FIELDS = ['kind', 'type', 'title', 'course_code', 'teacher', 'room', 'due', 'needs_minutes', 'date', 'day', 'start_time', 'end_time', 'status', 'notes'];
const STATUSES = ['open', 'done', 'cancelled'];
const TIME = /^\d{2}:\d{2}$/;
const blank = (x) => x === undefined || x === null || x === '';

export function validateAcademic(a) {
  if (!ACADEMIC_KINDS.includes(a.kind)) return 'Pick deadline, meetup or counseling hours';
  if (a.status && !STATUSES.includes(a.status)) return 'Unknown status';
  if (a.kind === 'deadline') {
    if (!String(a.title || '').trim()) return 'Give the deadline a title';
    if (a.type && !DEADLINE_TYPES.includes(a.type)) return 'Unknown deadline type';
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(a.due || '')) return 'Pick the due date and time';
    if (a.due > T.dt(T.addDays(T.today(), 366), '23:59')) return 'Pick a due date within a year';
    if (!blank(a.needs_minutes) && !(Number(a.needs_minutes) >= 15 && Number(a.needs_minutes) <= 6000)) {
      return 'Work needed must be between 15 minutes and 100 hours';
    }
    return null;
  }
  if (!String(a.teacher || '').trim()) return "Add the teacher's name";
  if (!TIME.test(a.start_time || '') || !TIME.test(a.end_time || '')) return 'Add a start and an end time';
  if (a.start_time >= a.end_time) return 'It must end after it starts';
  if (a.kind === 'meetup' && !/^\d{4}-\d{2}-\d{2}$/.test(a.date || '')) return 'Pick the meetup date';
  if (a.kind === 'office_hours' && (blank(a.day) || !Number.isInteger(Number(a.day)) || Number(a.day) < 0 || Number(a.day) > 6)) {
    return 'Pick the weekday';
  }
  return null;
}

// Fill defaults and coerce numbers before validating.
function normalize(a) {
  const n = { ...a };
  n.title = String(n.title || '').trim() || (n.kind === 'meetup' ? `Meet ${String(n.teacher || '').trim()}` : n.kind === 'office_hours' ? 'Counseling hours' : '');
  n.needs_minutes = blank(n.needs_minutes) ? null : Math.round(Number(n.needs_minutes));
  n.day = blank(n.day) ? null : Number(n.day);
  if (n.kind === 'deadline' && !n.type) n.type = 'assignment';
  return n;
}

function getItem(userId, id) {
  const item = db.prepare('SELECT * FROM academic_items WHERE id = ? AND user_id = ?').get(id, userId);
  if (!item) throw httpError(404, 'Not found');
  return item;
}

const withProgress = (i) => (i.kind === 'deadline' ? { ...i, ...academicProgress(i.id) } : i);

router.get('/', (req, res) => {
  const items = db.prepare(
    "SELECT * FROM academic_items WHERE user_id = ? ORDER BY COALESCE(due, date || 'T' || start_time, '9999'), day, start_time"
  ).all(req.userId).map(withProgress);
  res.json({ items, types: DEADLINE_TYPES });
});

router.post('/', (req, res) => {
  const b = normalize({ status: 'open', ...req.body });
  const err = validateAcademic(b);
  if (err) return res.status(400).json({ error: err });
  const id = db.prepare(`INSERT INTO academic_items (user_id, ${FIELDS.join(', ')}) VALUES (?, ${FIELDS.map(() => '?').join(', ')})`)
    .run(req.userId, ...FIELDS.map((f) => b[f] ?? null)).lastInsertRowid;
  const item = getItem(req.userId, id);
  res.json({ item: withProgress(item), conflicts: academicClashes(req.userId, item) });
});

router.put('/:id', (req, res) => {
  const cur = getItem(req.userId, req.params.id);
  const next = normalize({ ...cur, ...req.body, kind: cur.kind });
  const err = validateAcademic(next);
  if (err) return res.status(400).json({ error: err });
  db.prepare(`UPDATE academic_items SET ${FIELDS.map((f) => `${f}=?`).join(', ')} WHERE id=?`).run(...FIELDS.map((f) => next[f] ?? null), cur.id);
  if (cur.kind === 'deadline' && next.status !== 'open') dropOpenSessions(req.userId, cur.id);
  const item = getItem(req.userId, cur.id);
  res.json({ item: withProgress(item), conflicts: academicClashes(req.userId, item) });
});

router.delete('/:id', (req, res) => {
  deleteAcademic(req.userId, getItem(req.userId, req.params.id).id);
  res.json({ ok: true });
});

router.post('/:id/plan', (req, res) => {
  const item = getItem(req.userId, req.params.id);
  const result = planAcademicWork(req.userId, item);
  res.json({ ...result, item: withProgress(item) });
});

router.post('/:id/book', (req, res) => {
  res.json({ item: bookOfficeHour(req.userId, getItem(req.userId, req.params.id)) });
});
