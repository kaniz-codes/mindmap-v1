// Parse one line like "Lab report 2h by Friday" or "Call mom tomorrow 5pm" into a task.
// Rules only, no AI: fast, predictable, works offline.
import * as T from './time.js';

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_RE = `(today|tonight|tomorrow|tmr|${DAYS.map((d) => `${d}|${d.slice(0, 3)}`).join('|')})`;

function dayFrom(word, ref) {
  const w = word.toLowerCase();
  if (w === 'today' || w === 'tonight') return ref;
  if (w === 'tomorrow' || w === 'tmr') return T.addDays(ref, 1);
  const idx = DAYS.findIndex((d) => d === w || d.slice(0, 3) === w);
  if (idx < 0) return null;
  const diff = (idx - T.weekday(ref) + 7) % 7;
  return T.addDays(ref, diff === 0 ? 7 : diff);
}

function to24(h, m, ap) {
  let hh = Number(h);
  const mm = Number(m || 0);
  if (ap) {
    const pm = ap.toLowerCase().startsWith('p');
    if (pm && hh < 12) hh += 12;
    if (!pm && hh === 12) hh = 0;
  } else if (hh >= 1 && hh <= 6) hh += 12; // "at 5" almost always means 5 PM for students
  if (hh > 23 || mm > 59) return null;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function parseQuickAdd(text, ref = T.today()) {
  let s = ` ${String(text || '').trim()} `;
  const out = { minutes: 60, priority: 'medium', date: null, time: null, deadline: null };
  const cut = (re, fn) => {
    const m = s.match(re);
    if (m) {
      fn(m);
      s = s.replace(m[0], ' ');
    }
  };

  cut(/\s(!+|urgent|asap|important)\s/i, () => { out.priority = 'high'; });
  cut(/\s(\d+(?:\.\d+)?)\s?(h|hr|hrs|hour|hours)(?:\s?(\d+)\s?(m|min|mins))?\s/i, (m) => { out.minutes = Math.round(Number(m[1]) * 60 + Number(m[3] || 0)); });
  cut(/\s(\d+)\s?(m|min|mins|minutes)\s/i, (m) => { out.minutes = Number(m[1]); });
  cut(new RegExp(`\\s(?:by|due|before)\\s${DAY_RE}\\s`, 'i'), (m) => { out.deadline = dayFrom(m[1], ref); });
  cut(/\s(?:at\s)?(\d{1,2})(?::(\d{2}))?\s?(am|pm|a|p)\s/i, (m) => { out.time = to24(m[1], m[2], m[3]); });
  cut(/\sat\s(\d{1,2})(?::(\d{2}))?\s/i, (m) => { out.time = to24(m[1], m[2], null); });
  cut(new RegExp(`\\s(?:on\\s)?${DAY_RE}\\s`, 'i'), (m) => { out.date = dayFrom(m[1], ref); });
  if (/\btonight\b/i.test(text) && !out.time) out.time = null;

  out.minutes = Math.max(10, Math.min(480, out.minutes));
  out.title = s.replace(/\s+/g, ' ').trim().replace(/^[-,.:]+|[-,.:]+$/g, '').trim();
  if (out.title) out.title = out.title[0].toUpperCase() + out.title.slice(1);
  if (out.time && !out.date) out.date = ref;
  return out;
}
