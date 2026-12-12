// My Schedule: Day / Week / Month views of the timeline.
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ImageUp } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useApi } from '../lib/app.jsx';
import { Skeleton } from '../components/ui.jsx';
import { addDays, fmtDate, minutesBetween, nowDt, parseDate, startOfWeek, today } from '../lib/format.js';
import WeekView from './schedule/WeekView.jsx';
import { Conflicts, DateNav } from './schedule/shared.jsx';
import './timeline.css';


const KEEP = new Set(['class', 'activity']);

// Free time once only classes and activities count as busy: the server's free gaps plus
// the time of hidden items, minus the kept items. Past days and past hours show no free time.
function freeFor(day) {
  if (day.date < today()) return [];
  const now = day.date === today() ? nowDt() : '';
  const spans = [...day.free, ...day.items.filter((i) => !KEEP.has(i.kind))]
    .map((x) => ({ start: x.start, end: x.end })).sort((a, b) => (a.start < b.start ? -1 : 1));
  const merged = [];
  for (const x of spans) {
    const last = merged[merged.length - 1];
    if (last && x.start <= last.end) { if (x.end > last.end) last.end = x.end; } else merged.push({ ...x });
  }
  const busy = day.items.filter((i) => KEEP.has(i.kind));
  const out = [];
  for (const m of merged) {
    let cur = [{ start: m.start > now ? m.start : now, end: m.end }];
    for (const b of busy) {
      cur = cur.flatMap((c) => (b.end <= c.start || b.start >= c.end ? [c]
        : [{ start: c.start, end: b.start }, { start: b.end, end: c.end }].filter((r) => r.start < r.end)));
    }
    out.push(...cur.filter((c) => c.start < c.end));
  }
  return out.map((f) => ({ ...f, minutes: minutesBetween(f.start, f.end) })).filter((f) => f.minutes >= 30);
}

export default function Timeline() {
  const { prefs, openDialog } = useApp();
  const [params, setParams] = useSearchParams();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') ? params.get('date') : today();
  const ws = prefs?.week_start ?? 0;
  const go = (d) => setParams((p) => {
    const n = new URLSearchParams(p);
    if (d && d !== today()) n.set('date', d); else n.delete('date');
    return n;
  }, { replace: true });

  const from = startOfWeek(date, ws);
  const to = addDays(from, 6);
  const { data: raw, error } = useApi(`/timeline?from=${from}&to=${to}`);

  // v1: the week shows only classes and extracurricular activities.
  const data = useMemo(() => raw && {
    ...raw,
    days: raw.days.map((d) => ({ ...d, items: d.items.filter((i) => KEEP.has(i.kind)), deadlines: [], free: freeFor(d), load: null })),
    conflicts: raw.conflicts.filter((c) => KEEP.has(c.a.kind) && KEEP.has(c.b.kind) && c.date >= today()),
  }, [raw]);
  const conflictKeys = useMemo(() => new Set((data?.conflicts || []).flatMap((c) => [`${c.a.kind}:${c.a.id}`, `${c.b.kind}:${c.b.id}`])), [data]);

  // Click a class or activity to edit it, e.g. move it to another day or time.
  const openItem = async (i) => {
    if (i.kind === 'class') {
      const { classes } = await api.get('/classes');
      const c = classes.find((x) => x.id === i.id);
      if (c) openDialog('class', { initial: c });
    } else if (i.kind === 'activity') {
      const { activities } = await api.get('/activities');
      const a = activities.find((x) => x.id === i.id);
      if (a) openDialog('activity', { initial: a });
    }
  };

  const nav = <DateNav label={`${fmtDate(from)} – ${fmtDate(to, parseDate(from).getMonth() === parseDate(to).getMonth() ? { day: 'numeric' } : undefined)}`} onPrev={() => go(addDays(from, -7))} onNext={() => go(addDays(from, 7))} onToday={() => go(today())} isCurrent={from === startOfWeek(today(), ws)} prevLabel="Previous week" nextLabel="Next week" todayLabel="This week" />;

  return (
    <div className="page timeline-page">
      <div className="page-head">
        <div>
          <h1>My Schedule</h1>
          <p>Your weekly classes and extracurricular activities. Green dashed blocks are free time. Click a class to reschedule it.</p>
        </div>
        <div className="page-actions">
          <Link className="btn primary" to="/schedule/import"><ImageUp size={17} />Upload class routine</Link>
        </div>
      </div>

      <div className="tl-toolbar" data-tour="schedule-nav">
        <div className="row wrap tl-toolbar-right">{nav}</div>
      </div>

      {error && <div className="form-error" style={{ marginBottom: 16 }}>{error.message}</div>}
      {!data ? <Skeleton h={480} /> : (
        <div key={from} className="stack tl-view" style={{ gap: 20 }} data-tour="schedule-view">
          <section className="card tl-resched">
            <div className="card-head"><h2>Needs rescheduling</h2>{data.conflicts.length > 0 && <span className="badge danger">{data.conflicts.length}</span>}</div>
            {data.conflicts.length === 0
              ? <div className="small muted">All clear. Nothing clashes this week.</div>
              : <Conflicts list={data.conflicts} />}
          </section>
          <WeekView data={data} date={date} missed={[]} conflictKeys={conflictKeys} onOpenDay={() => {}} onOpenItem={openItem} />
        </div>
      )}
    </div>
  );
}
