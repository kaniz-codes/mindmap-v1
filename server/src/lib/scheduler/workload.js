// How full each day is, and where things overlap.
import { db } from '../../db.js';
import * as T from '../time.js';
import { busyBlocks } from './time-blocks.js';

export function levelFor(minutes) {
  if (minutes <= 0) return 'Free';
  if (minutes < 180) return 'Light';
  if (minutes < 300) return 'Medium';
  if (minutes < 420) return 'Busy';
  return 'Very Busy';
}

export function weekMood(totalMinutes) {
  if (totalMinutes < 900) return 'Relaxed';
  if (totalMinutes < 1500) return 'Balanced';
  if (totalMinutes < 2100) return 'Busy';
  return 'Overloaded';
}

export function workload(userId, from, to) {
  const blocks = busyBlocks(userId, from, to);
  const days = [];
  for (let d = from; d <= to; d = T.addDays(d, 1)) {
    const own = blocks.filter((b) => b.date === d);
    const minutes = own.reduce((s, b) => s + T.minutesBetween(b.start, b.end), 0);
    days.push({
      date: d,
      weekday: T.DAY_NAMES[T.weekday(d)],
      classes: own.filter((b) => b.kind === 'class').length,
      tasks: own.filter((b) => b.kind === 'task').length,
      activities: own.filter((b) => b.kind === 'activity').length,
      minutes,
      level: levelFor(minutes),
    });
  }
  const total = days.reduce((s, d) => s + d.minutes, 0);
  return { days, totalMinutes: total, mood: weekMood(total) };
}

export function conflicts(userId, from, to) {
  const ignored = new Set(
    db.prepare('SELECT conflict_key FROM conflict_ignores WHERE user_id = ?').all(userId).map((r) => r.conflict_key)
  );
  const blocks = busyBlocks(userId, from, to, { includeCompleted: false });
  const out = [];
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i];
      const b = blocks[j];
      if (b.start >= a.end) break;
      if (a.date !== b.date) continue;
      const overlap = T.minutesBetween(b.start, a.end < b.end ? a.end : b.end);
      if (overlap <= 0) continue;
      const key = `${[`${a.kind}:${a.id}`, `${b.kind}:${b.id}`].sort().join('|')}@${a.date}`;
      if (ignored.has(key)) continue;
      out.push({ key, date: a.date, a, b, overlapMinutes: overlap });
    }
  }
  return out;
}
