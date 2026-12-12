// Local wall-clock helpers matching the server: dates 'YYYY-MM-DD', datetimes 'YYYY-MM-DDTHH:MM'.
const pad = (n) => String(n).padStart(2, '0');
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAYS_SHORT = DAYS.map((d) => d.slice(0, 3));

export const toDateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toDateStr(new Date());
export const nowDt = () => { const d = new Date(); return `${toDateStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const parseDate = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return toDateStr(d); };
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
export const weekday = (s) => parseDate(s).getDay();
export const startOfWeek = (s, weekStart = 0) => addDays(s, -((weekday(s) - weekStart + 7) % 7));
export const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };
export const timeOf = (dt) => dt?.slice(11, 16);
export const dateOf = (dt) => dt?.slice(0, 10);
export const minutesBetween = (a, b) => Math.round((dtMs(b) - dtMs(a)) / 60000);
export const dtMs = (s) => parseDate(s).getTime() + toMin(s.slice(11, 16) || '00:00') * 60000;
export const addMinutesDt = (s, m) => { const d = new Date(dtMs(s) + m * 60000); return `${toDateStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function fmtTime(hhmm) {
  if (!hhmm) return '';
  const m = toMin(hhmm.length > 5 ? hhmm.slice(11, 16) : hhmm);
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(m % 60)} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function fmtRange(start, end) {
  return `${fmtTime(start)} – ${fmtTime(end)}`;
}

export function fmtDuration(min) {
  if (min == null) return '';
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function fmtDate(s, opts = { month: 'short', day: 'numeric' }) {
  if (!s) return '';
  return parseDate(s).toLocaleDateString('en-US', opts);
}

export function fmtDayLabel(s) {
  if (!s) return '';
  const diff = daysBetween(today(), s.slice(0, 10));
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff < 7) return DAYS[weekday(s)];
  return fmtDate(s, { weekday: 'short', month: 'short', day: 'numeric' });
}

// "Due tomorrow", "Due in 3 days", "Due Oct 11", "2 days overdue"
export function fmtDue(s) {
  if (!s) return 'No deadline';
  const diff = daysBetween(today(), s.slice(0, 10));
  if (diff < -1) return `${-diff} days overdue`;
  if (diff === -1) return 'Due yesterday';
  if (diff === 0) return 'Due today';
  if (diff === 1) return 'Due tomorrow';
  if (diff < 7) return `Due in ${diff} days`;
  return `Due ${fmtDate(s)}`;
}

export function timeLeft(s) {
  if (!s) return '';
  const diff = daysBetween(today(), s.slice(0, 10));
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  if (diff < 14) return `${diff}d`;
  return `${Math.round(diff / 7)}w`;
}

export function fmtSlot(start, end) {
  return `${fmtDayLabel(start)} ${fmtRange(start, end)}`;
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
