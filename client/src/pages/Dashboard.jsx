// Dashboard: "What do I do now?" One list for today, a way to add things, and a small side column.
// Hard days switch to one thing at a time.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, SkipForward, ChevronRight, Leaf, CalendarClock } from 'lucide-react';
import { useApp, useApi } from '../lib/app.jsx';
import { Checkbox, CountUp, PageSkeleton } from '../components/ui.jsx';
import { fmtDue, fmtDuration, fmtTime, greeting, minutesBetween, nowDt, today } from '../lib/format.js';
import { ProgressSection } from './Progress.jsx';
import './dashboard.css';

// Re-render every 30s so "now" and time left stay fresh.
function useClock() {
  const [, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);
  return nowDt();
}


// The main list: missed work first, then today in time order with free gaps and the current item marked.
function TodayList({ data, loose, now }) {
  const { completeTask, uncompleteTask, pushLater, openDialog } = useApp();
  const toggle = (t, isDone) => (isDone ? uncompleteTask(t) : completeTask(t));
  const rows = [
    ...data.schedule.items.map((i) => ({ type: 'item', at: i.start, i })),
    ...data.schedule.free.filter((f) => f.end > now && f.minutes >= 30).map((f) => ({ type: 'free', at: f.start > now ? f.start : now, f })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const tasks = [...data.schedule.items.filter((i) => i.kind === 'task'), ...loose];
  const done = tasks.filter((t) => t.status === 'completed').length;

  const TaskActions = ({ t, primary }) => (
    <>
      <button className={`btn xs ${primary ? 'primary' : 'ghost'} td-later`} onClick={() => pushLater(t)} title="Move to the next good free slot"><SkipForward size={14} />Later</button>
      {primary && <button className="btn xs ghost" onClick={() => openDialog('reschedule', { task: t })} aria-label={`Choose a time for ${t.title}`} title="Choose a time"><CalendarClock size={14} /></button>}
    </>
  );

  return (
    <section className="card today-card" data-tour="today">
      <div className="card-head">
        <h2>Today</h2>
        {tasks.length > 0 && <span className="today-count">{done}/{tasks.length} done</span>}
      </div>

      {data.missed.length > 0 && (
        <div className="td-group">
          {data.missed.map((t) => (
            <div key={`m${t.id}`} className="td-row missed">
              <span className="td-time">Missed</span>
              <span className="grow truncate strong">{t.title}</span>
              <span className="td-meta">{fmtDuration(t.estimated_minutes)}</span>
              <TaskActions t={t} primary />
            </div>
          ))}
        </div>
      )}

      {rows.length === 0 && loose.length === 0 && <p className="muted td-empty"><Leaf size={16} /> Nothing planned. Add something above.</p>}
      <div className="td-group">
        {rows.map((r) => {
          if (r.type === 'free') {
            return <div key={`f${r.at}`} className="td-free"><span className="td-time">{fmtTime(r.at)}</span><span>Free · {fmtDuration(minutesBetween(r.at, r.f.end))}</span></div>;
          }
          const i = r.i;
          const isTask = i.kind === 'task';
          const isDone = i.status === 'completed';
          const isNow = i.start <= now && i.end > now && !isDone;
          const past = i.end <= now && !isNow;
          return (
            <div key={`${i.kind}${i.id}${i.start}`} className={`td-row ${i.kind} ${isDone ? 'done' : ''} ${isNow ? 'now' : ''} ${past && !isTask ? 'past' : ''}`}>
              <span className="td-time">{isNow ? <b className="now-tag">Now</b> : fmtTime(i.start)}</span>
              {isTask ? <Checkbox checked={isDone} onChange={() => toggle(i, isDone)} label={isDone ? `Mark ${i.title} as not done` : `Done: ${i.title}`} /> : <span className={`dot ${i.kind}`} />}
              <span className="grow truncate">{i.title}</span>
              <span className="td-meta">{i.kind === 'class' ? (i.room ? `Room ${i.room}` : 'Class') : i.kind === 'activity' ? (i.location || 'Activity') : fmtDuration(i.minutes)}</span>
              {isTask && !isDone && <TaskActions t={i} />}
            </div>
          );
        })}
        {loose.map((t) => (
          <div key={`l${t.id}`} className={`td-row task ${t.status === 'completed' ? 'done' : ''}`}>
            <span className="td-time">Any time</span>
            <Checkbox checked={t.status === 'completed'} onChange={() => toggle(t, t.status === 'completed')} label={t.status === 'completed' ? `Mark ${t.title} as not done` : `Done: ${t.title}`} />
            <span className="grow truncate">{t.title}</span>
            <span className="td-meta">{fmtDuration(t.estimated_minutes)}</span>
            {t.status !== 'completed' && <TaskActions t={t} />}
          </div>
        ))}
      </div>
      <Link to="/schedule?view=week" className="card-link">See my week <ChevronRight size={15} /></Link>
    </section>
  );
}

// The whole day as one bar: busy blocks, free gaps and a "now" line.
const minOf = (dt) => Number(dt.slice(11, 13)) * 60 + Number(dt.slice(14, 16));

function DayTimeline({ schedule, now }) {
  const { items, free } = schedule;
  const spans = [...items, ...free];
  const from = Math.floor(Math.min(8 * 60, ...spans.map((x) => minOf(x.start))) / 60) * 60;
  const to = Math.ceil(Math.max(22 * 60, ...spans.map((x) => minOf(x.end))) / 60) * 60;
  const pos = (m) => `${((Math.min(Math.max(m, from), to) - from) / (to - from)) * 100}%`;
  const width = (s, e) => `${((Math.min(e, to) - Math.max(s, from)) / (to - from)) * 100}%`;
  const nowMin = minOf(now);
  const freeLeft = free.filter((f) => f.end > now && f.minutes >= 30)
    .reduce((m, f) => m + minutesBetween(f.start > now ? f.start : now, f.end), 0);
  const ticks = [];
  for (let h = from; h <= to; h += 120) ticks.push(h);
  const hour = (m) => { const h = Math.floor(m / 60) % 24; return `${h % 12 === 0 ? 12 : h % 12}${h >= 12 ? 'PM' : 'AM'}`; };

  return (
    <section className="card day-tl">
      <div className="card-head">
        <h2>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</h2>
        <span className="small strong">{freeLeft ? `${fmtDuration(freeLeft)} free` : 'No free time left'}</span>
      </div>
      <div className="dtl-track">
        {free.map((f) => (
          <div key={`f${f.start}`} className={`dtl-block gap ${f.end <= now ? 'past' : ''}`} style={{ left: pos(minOf(f.start)), width: width(minOf(f.start), minOf(f.end)) }}
            title={`Free ${fmtTime(f.start)} – ${fmtTime(f.end)}`}>
            <span>Free</span>
          </div>
        ))}
        {items.map((i) => (
          <div key={`${i.kind}${i.id}${i.start}`} className={`dtl-block ${i.kind} ${i.status === 'completed' ? 'done' : ''} ${i.end <= now ? 'past' : ''}`}
            style={{ left: pos(minOf(i.start)), width: width(minOf(i.start), minOf(i.end)) }}
            title={`${i.title} · ${fmtTime(i.start)} – ${fmtTime(i.end)}`}>
            <span>{i.title.split(' · ')[0]}</span>
          </div>
        ))}
        {nowMin > from && nowMin < to && (
          <div className="dtl-now" style={{ left: pos(nowMin) }} title="You are here">
            <svg viewBox="0 0 40 56" role="img" aria-label="You are here">
              <circle cx="20" cy="7" r="6" />
              <rect x="11" y="15" width="18" height="20" rx="5" />
              <rect x="5" y="16" width="6" height="19" rx="3" />
              <rect x="29" y="16" width="6" height="19" rx="3" />
              <rect x="12" y="34" width="7" height="20" rx="3.5" />
              <rect x="21" y="34" width="7" height="20" rx="3.5" />
            </svg>
          </div>
        )}
      </div>
      <div className="dtl-ticks">
        {ticks.map((h) => <span key={h} style={{ left: pos(h) }}>{hour(h)}</span>)}
      </div>
      <div className="dtl-legend">
        <span><i className="class" />Class</span><span><i className="task" />Task</span>
        <span><i className="activity" />Activity</span><span><i className="gap" />Free</span>
      </div>
    </section>
  );
}

function ComingUp({ list }) {
  return (
    <section className="card">
      <div className="card-head"><h2>Upcoming tasks</h2></div>
      {list.length === 0 && <div className="small muted">Nothing due soon.</div>}
      <div className="mini-list">
        {list.slice(0, 5).map((d) => (
          <div key={`${d.kind}${d.id}`} className="mini">
            <span className={`dot ${d.kind === 'registration' ? 'activity' : d.kind === 'academic' ? 'class' : 'deadline'}`} />
            <span className="grow truncate">{d.title.replace('Register: ', '')}</span>
            <span className={`due ${d.priority === 'high' ? 'high' : ''}`}>{fmtDue(d.due).replace('Due ', '')}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Dashboard() {
  const { user } = useApp();
  const { data, error } = useApi('/dashboard');
  const { data: dayTasks } = useApi(`/tasks?from=${today()}&to=${today()}&status=pending,in_progress,rescheduled,completed`);
  const now = useClock();
  useEffect(() => {
    if (data && window.location.hash === '#progress') setTimeout(() => document.getElementById('progress')?.scrollIntoView({ behavior: 'smooth' }), 400);
  }, [data]);

  if (error) return <div className="page"><div className="form-error">{error.message}</div></div>;
  if (!data) return <PageSkeleton />;
  const name = user?.name?.split(' ')[0] || data.user.name;
  const loose = (dayTasks?.tasks || []).filter((t) => !t.scheduled_start);

  return (
    <div className="page dashboard">
      <div className="dash-head">
        <h1>{greeting()}, {name}</h1>
        {data.streak > 0 && <span className="pill streak" title={`${data.streak} productive days in a row`}><Flame size={15} /><CountUp value={data.streak} duration={500} /></span>}
      </div>

      <DayTimeline schedule={data.schedule} now={now} />
      <div className="dash-grid">
        <TodayList data={data} loose={loose} now={now} />
        <ComingUp list={data.deadlines} />
      </div>
      <ProgressSection compact />
    </div>
  );
}
