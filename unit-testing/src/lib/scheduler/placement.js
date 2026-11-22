// Choosing times: ranked slots, splitting a long task, laying out a roadmap.
import { prefsFor } from '../../db.js';
import * as T from '../time.js';
import { busyBlocks, freeSlotsFromBlocks, loadByDate, MIN_SLOT } from './time-blocks.js';

const PRIORITY_WEIGHT = { high: 8, medium: 4, low: 1.5 };

const STUDY_WINDOWS = {
  morning: [8 * 60, 12 * 60],
  afternoon: [12 * 60, 17 * 60],
  evening: [17 * 60, 22 * 60],
};

// Rank every legal placement for a block of `minutes` before `deadline`.
export function suggestSlots(userId, {
  minutes, deadline = null, priority = 'medium', excludeTaskId = null, notBefore = null,
  limit = 3, extraBusy = [], preferred = null, weekCap = null, dayCap = null, horizonDays = 14, distinctDays = true,
  onlyDate = null,
}) {
  const prefs = prefsFor(userId);
  const now = T.nowDt();
  const nb = notBefore && notBefore > now ? notBefore : now;
  const dl = T.deadlineDt(deadline);
  const startDate = onlyDate || nb.slice(0, 10);
  let endDate = onlyDate || (dl ? dl.slice(0, 10) : T.addDays(startDate, horizonDays));
  if (!onlyDate && dl && T.daysBetween(startDate, endDate) > 200) endDate = T.addDays(startDate, 200);
  if (endDate < startDate) return [];

  const blocks = busyBlocks(userId, startDate, endDate, { excludeTaskId, extra: extraBusy });
  const free = freeSlotsFromBlocks(prefs, blocks, startDate, endDate, { nowDt: now });
  const load = loadByDate(blocks);
  const window = STUDY_WINDOWS[preferred || prefs.preferred_study] || null;
  const todayDate = T.today();
  const candidates = [];

  for (const date of Object.keys(free)) {
    const dayLoad = load[date] || 0;
    for (const slot of free[date]) {
      const s0 = T.toMin(T.splitDt(slot.start).time);
      const e0 = T.toMin(T.splitDt(slot.end).time);
      for (let s = Math.ceil(s0 / 15) * 15; s + minutes <= e0; s += 30) {
        const start = T.dt(date, T.fromMin(s));
        const end = T.dt(date, T.fromMin(s + minutes));
        if (start < nb) continue;
        if (dl && end > dl) continue;
        if (dayCap && (dayCap.used[date] || 0) > 0 && (dayCap.used[date] || 0) + minutes > dayCap.max) continue;
        if (weekCap) {
          const wk = T.startOfWeek(date, prefs.week_start);
          if ((weekCap.used[wk] || 0) + minutes > weekCap.minutesPerWeek) continue;
        }
        const reasons = [];
        let score = 100;
        if (window && s >= window[0] && s + minutes <= window[1]) {
          score += 25;
          reasons.push(`matches your ${preferred || prefs.preferred_study} study time`);
        }
        const daysOut = T.daysBetween(todayDate, date);
        score -= daysOut * (PRIORITY_WEIGHT[priority] || 4);
        score -= (dayLoad / 60) * 5;
        if (dayLoad < 180) reasons.push(dayLoad ? `light day (${T.fmtDuration(dayLoad)} planned)` : 'nothing else planned that day');
        else if (dayLoad >= 420) reasons.push(`busy day (${T.fmtDuration(dayLoad)} planned)`);
        if (dayLoad + minutes > prefs.max_daily_minutes) score -= 35;
        if (dl) {
          const hoursLeft = T.minutesBetween(end, dl) / 60;
          if (hoursLeft < 12) {
            score -= 20;
            reasons.push('cuts it close to the deadline');
          } else if (hoursLeft >= 24) {
            const d = Math.floor(hoursLeft / 24);
            reasons.push(`leaves ${d} day${d > 1 ? 's' : ''} before the deadline`);
          }
        }
        if (s >= 21 * 60) score -= 10;
        if (s < 8 * 60 + 30) score -= 5;
        candidates.push({
          date, start, end, minutes, score: Math.round(score * 10) / 10, reasons,
          label: T.fmtSlot(start, end),
        });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.start.localeCompare(b.start));
  if (!distinctDays) return candidates.slice(0, limit);
  const picked = [];
  const days = new Set();
  for (const c of candidates) {
    if (picked.length >= limit) break;
    if (days.has(c.date)) continue;
    days.add(c.date);
    picked.push(c);
  }
  for (const c of candidates) {
    if (picked.length >= limit) break;
    if (!picked.includes(c)) picked.push(c);
  }
  return picked;
}

// Break a task that does not fit anywhere whole into chunks, one per day where possible.
export function splitPlan(userId, { minutes, deadline = null, excludeTaskId = null, piece = 60, priority = 'medium' }) {
  const prefs = prefsFor(userId);
  const now = T.nowDt();
  const startDate = now.slice(0, 10);
  const dl = T.deadlineDt(deadline);
  let endDate = dl ? dl.slice(0, 10) : T.addDays(startDate, 14);
  if (endDate < startDate) return { possible: false, chunks: [], missingMinutes: minutes };
  if (T.daysBetween(startDate, endDate) > 200) endDate = T.addDays(startDate, 200);
  const blocks = busyBlocks(userId, startDate, endDate, { excludeTaskId });
  const free = freeSlotsFromBlocks(prefs, blocks, startDate, endDate, { nowDt: now });
  const window = STUDY_WINDOWS[prefs.preferred_study];
  const chunks = [];
  let remaining = minutes;

  const pickFrom = (slots) => {
    const usable = slots.filter((s) => !dl || s.start < dl);
    if (!usable.length) return null;
    if (!window) return usable[0];
    return usable.find((s) => T.toMin(T.splitDt(s.end).time) > window[0]) || usable[0];
  };

  for (let pass = 0; pass < 2 && remaining > 0; pass++) {
    for (const date of Object.keys(free)) {
      if (remaining <= 0) break;
      const slot = pickFrom(free[date]);
      if (!slot) continue;
      let s = T.toMin(T.splitDt(slot.start).time);
      const e = T.toMin(T.splitDt(slot.end).time);
      if (window && s < window[0] && e - window[0] >= MIN_SLOT) s = window[0];
      s = Math.ceil(s / 15) * 15;
      const size = Math.min(remaining, pass === 0 ? piece : e - s, e - s);
      if (size < MIN_SLOT && size < remaining) continue;
      const start = T.dt(date, T.fromMin(s));
      const end = T.dt(date, T.fromMin(s + size));
      if (dl && end > dl) continue;
      chunks.push({ date, start, end, minutes: size, label: T.fmtSlot(start, end) });
      remaining -= size;
      // Consume what we used so pass two doesn't hand out the same minutes.
      slot.start = end;
      slot.minutes -= size;
      if (slot.minutes < MIN_SLOT) free[date] = free[date].filter((x) => x !== slot);
    }
  }
  chunks.sort((a, b) => a.start.localeCompare(b.start));
  return { possible: remaining <= 0, chunks, missingMinutes: Math.max(0, remaining), priority };
}
