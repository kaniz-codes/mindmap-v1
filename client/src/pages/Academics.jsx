// Academics: the week calendar of classes, meetups and work sessions, with academic tasks beside it.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus, FileText, Puzzle, NotebookPen, Mic, GraduationCap, Clock, MapPin, CalendarPlus, CalendarDays, Check, Pencil, Trash2, Ban, Undo2,
  ChevronDown, ImageUp, Flag,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useApi } from '../lib/app.jsx';
import { EmptyState, Menu, PageSkeleton, ProgressBar, Ring, Skeleton } from '../components/ui.jsx';
import { DAYS, DAYS_SHORT, addDays, daysBetween, fmtDate, fmtDayLabel, fmtDuration, fmtTime, nowDt, startOfWeek, today, weekday } from '../lib/format.js';
import Schedule from './Schedule.jsx';
import WeekView from './schedule/WeekView.jsx';
import { DateNav, DayAgenda, missedOn, useMissed } from './schedule/shared.jsx';
import './timeline.css';
import './academics.css';

const TYPE_ICON = { assignment: FileText, project: Puzzle, exam: NotebookPen, presentation: Mic };
const atOf = (i) => (i.kind === 'meetup' ? `${i.date}T${i.start_time}` : i.due);
// Classes, meetups and deadline work sessions are academic; everything else shows faint.
const isAcademic = (i) => i.kind === 'class' || i.kind === 'meetup' || (i.kind === 'task' && !!i.academic_id);

function countdown(due) {
  const d = daysBetween(today(), due.slice(0, 10));
  if (d < 0) return 'Past';
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  return `${d} days`;
}

function DeadlineRow({ item, busy, onPlan, onStatus, onEdit, onDelete }) {
  const Icon = TYPE_ICON[item.type] || FileText;
  const days = daysBetween(today(), item.due.slice(0, 10));
  const need = item.needs_minutes || 0;
  const unplanned = need - item.plannedMinutes;
  const open = item.status === 'open';
  const soon = open && days <= 3;
  const menu = [
    { label: 'Edit', icon: Pencil, onClick: () => onEdit(item) },
    item.status === 'done' && { label: 'Not done yet', icon: Undo2, onClick: () => onStatus(item, 'open') },
    { label: 'Delete', icon: Trash2, danger: true, onClick: () => onDelete(item) },
  ].filter(Boolean);
  return (
    <div className={`ac-dl ${soon ? 'soon' : ''} ${open ? '' : 'closed'}`}>
      <Ring value={((14 - Math.max(0, days)) / 14) * 100} size={40} stroke={4} color={soon ? 'var(--danger)' : 'var(--deadline)'} label={`${countdown(item.due)} left`}>
        <b className="ac-ring-num">{item.status === 'done' ? <Check size={14} /> : days < 0 ? '!' : days}</b>
      </Ring>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="ac-dl-title"><Icon size={14} /><span className="truncate">{item.title}</span></div>
        <div className="ac-dl-meta">
          {item.course_code && <span className="badge class">{item.course_code}</span>}
          <span>{fmtDate(item.due, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
        </div>
        {need > 0 && (
          <div className="ac-progress" title={`${fmtDuration(item.doneMinutes)} done of ${fmtDuration(need)}`}>
            <ProgressBar value={(item.doneMinutes / need) * 100} kind="deadline" label={`${fmtDuration(item.doneMinutes)} of ${fmtDuration(need)} done`} />
            <span>{fmtDuration(item.doneMinutes)}/{fmtDuration(need)}</span>
          </div>
        )}
        {open && (
          <div className="ac-dl-actions">
            {unplanned > 0 && item.due > nowDt() && (
              <button className="btn xs primary" disabled={busy} onClick={() => onPlan(item)}><CalendarPlus size={14} />Plan {fmtDuration(unplanned)}</button>
            )}
            <button className="btn xs soft" onClick={() => onStatus(item, 'done')}><Check size={14} />Done</button>
          </div>
        )}
      </div>
      <Menu label={`More actions for ${item.title}`} items={menu} />
    </div>
  );
}

function PersonRow({ item, badge, action, menu }) {
  return (
    <div className="ac-row">
      {badge}
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="strong truncate">{item.teacher}</div>
        <div className="small muted ac-sub"><Clock size={13} />{fmtTime(item.start_time)} – {fmtTime(item.end_time)}{item.room && <><MapPin size={13} />{item.room}</>}</div>
      </div>
      {action}
      <Menu label={`More actions for ${item.teacher}`} items={menu} />
    </div>
  );
}

export default function Academics() {
  const { openDialog, refresh, toast, prefs } = useApp();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const setParam = (k, v) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  // ?tab=routine (old Classes links) opens the routine editor in place of the calendar.
  const editing = params.get('tab') === 'routine';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') ? params.get('date') : today();
  const ws = prefs?.week_start ?? 0;
  const from = startOfWeek(date, ws);
  const to = addDays(from, 6);

  const { data, error } = useApi('/academics');
  const { data: tl } = useApi(editing ? null : `/timeline?from=${from}&to=${to}`);
  const missedAll = useMissed();
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(null);

  const week = useMemo(() => tl && {
    ...tl,
    days: tl.days.map((d) => ({
      ...d,
      items: d.items.map((i) => (isAcademic(i) ? i : { ...i, kind: 'other' })),
      deadlines: d.deadlines.filter((x) => x.kind === 'academic'),
    })),
  }, [tl]);
  const conflictKeys = useMemo(() => new Set((tl?.conflicts || []).flatMap((c) => [`${c.a.kind}:${c.a.id}`, `${c.b.kind}:${c.b.id}`])), [tl]);
  const missed = missedAll.filter((t) => t.academic_id);

  if (error) return <div className="page"><div className="form-error">{error.message}</div></div>;
  if (!data) return <PageSkeleton />;

  const now = nowDt();
  const deadlines = data.items.filter((i) => i.kind === 'deadline');
  const open = deadlines.filter((i) => i.status === 'open' && i.due >= now).sort((a, b) => a.due.localeCompare(b.due));
  const closed = deadlines.filter((i) => !open.includes(i)).sort((a, b) => b.due.localeCompare(a.due));
  const hours = data.items.filter((i) => i.kind === 'office_hours').sort((a, b) => a.day - b.day || a.start_time.localeCompare(b.start_time));
  const meetups = data.items.filter((i) => i.kind === 'meetup' && i.status === 'open' && `${i.date}T${i.end_time}` >= now).sort((a, b) => atOf(a).localeCompare(atOf(b)));
  const dueThisWeek = (week?.days || []).flatMap((d) => d.deadlines.map((x) => ({ ...x, date: d.date })));
  const selDay = week?.days.find((d) => d.date === selected);

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); refresh(); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  const plan = (i) => run(async () => {
    const r = await api.post(`/academics/${i.id}/plan`);
    if (r.risk) toast(`Planned ${r.sessions.length} session${r.sessions.length === 1 ? '' : 's'}. Still ${fmtDuration(r.remaining)} short before the deadline.`, 'error', 5000);
    else toast(`Planned ${r.sessions.length} work session${r.sessions.length === 1 ? '' : 's'} in your free time`);
  });
  const setStatus = (i, status) => run(async () => {
    await api.put(`/academics/${i.id}`, { status });
    toast({ done: 'Marked done', open: 'Reopened', cancelled: 'Meetup cancelled' }[status], status === 'done' ? 'success' : 'info');
  });
  // Jump the calendar to a meetup's week and open its day.
  const showOn = (d) => { setParam('date', d === today() ? null : d); setSelected(d); };
  const book = (h) => run(async () => {
    const r = await api.post(`/academics/${h.id}/book`);
    showOn(r.item.date);
    toast(`Booked ${fmtDayLabel(r.item.date)} ${fmtTime(r.item.start_time)} with ${h.teacher}`, 'success', 6000, {
      label: 'Show in My Schedule', onClick: () => navigate(`/schedule?view=week&date=${r.item.date}`),
    });
  });
  const remove = (i) => run(async () => { await api.del(`/academics/${i.id}`); toast('Removed', 'info'); });
  const edit = (i) => openDialog('academic', { initial: i });
  const add = (kind) => openDialog('academic', { kind });
  const menuFor = (i) => [
    { label: 'Edit', icon: Pencil, onClick: () => edit(i) },
    i.kind === 'meetup' && { label: 'Cancel meetup', icon: Ban, onClick: () => setStatus(i, 'cancelled') },
    { label: 'Delete', icon: Trash2, danger: true, onClick: () => remove(i) },
  ].filter(Boolean);
  const rowProps = { busy, onPlan: plan, onStatus: setStatus, onEdit: edit, onDelete: remove };

  return (
    <div className="page academics">
      <div className="page-head">
        <div>
          <h1>Academics</h1>
          <p>Your classes, deadlines and counseling hours.</p>
        </div>
        <div className="page-actions">
          <span className="row" data-tour="classes-actions">
            <Link className="btn" to="/schedule/import"><ImageUp size={17} />Upload routine</Link>
            <button className="btn" onClick={() => openDialog('class')}><Plus size={17} />Add class</button>
          </span>
          <button className="btn primary" data-tour="ac-add" onClick={() => add('deadline')}><Plus size={17} />Add</button>
        </div>
      </div>

      <div className="ac-layout">
        <div className="ac-main" data-tour="ac-calendar">
          <div className="ac-cal-bar">
            {editing ? <h2>Weekly routine</h2> : (
              <DateNav label={`${fmtDate(from)} – ${fmtDate(to)}`} onPrev={() => setParam('date', addDays(from, -7))} onNext={() => setParam('date', addDays(from, 7))}
                onToday={() => setParam('date', null)} isCurrent={from === startOfWeek(today(), ws)} prevLabel="Previous week" nextLabel="Next week" todayLabel="This week" />
            )}
            <button className="btn sm" onClick={() => setParam('tab', editing ? null : 'routine')}>
              {editing ? <><CalendarDays size={15} />Back to calendar</> : <><Pencil size={15} />Edit routine</>}
            </button>
          </div>

          {editing ? <Schedule embedded /> : !week ? <Skeleton h={480} /> : (
            <>
              <WeekView data={week} date={date} missed={missed} conflictKeys={conflictKeys} onOpenDay={setSelected} />
              {dueThisWeek.length > 0 && (
                <div className="ac-due-strip">
                  {dueThisWeek.map((x) => (
                    <span key={x.id} className={`ac-due ${x.status === 'completed' ? 'done' : ''}`}><Flag size={13} /><b>{DAYS_SHORT[weekday(x.date)]}</b>{x.title}</span>
                  ))}
                </div>
              )}
              {selDay && (
                <section className="card ac-agenda">
                  <div className="card-head"><h2>{fmtDayLabel(selDay.date)}</h2><span className="sub">{fmtDate(selDay.date, { weekday: 'long', month: 'short', day: 'numeric' })}</span></div>
                  <DayAgenda day={selDay} missed={missedOn(missed, selDay.date)} conflictKeys={conflictKeys} />
                </section>
              )}
            </>
          )}
        </div>

        <aside className="ac-side" data-tour="ac-tasks">
          <section className="card ac-panel">
            <div className="ac-panel-head"><h3>Deadlines</h3><button className="btn xs ghost" onClick={() => add('deadline')} aria-label="Add a deadline"><Plus size={14} /></button></div>
            {open.length === 0 && closed.length === 0 && <EmptyState icon={FileText} title="No deadlines yet." />}
            {open.map((i) => <DeadlineRow key={i.id} item={i} {...rowProps} />)}
            {closed.length > 0 && (
              <details className="ac-done">
                <summary><ChevronDown size={15} />Done · {closed.length}</summary>
                {closed.map((i) => <DeadlineRow key={i.id} item={i} {...rowProps} />)}
              </details>
            )}
          </section>

          <section className="card ac-panel">
            <div className="ac-panel-head"><h3>Meetups</h3><button className="btn xs ghost" onClick={() => add('meetup')} aria-label="Add a meetup"><Plus size={14} /></button></div>
            {meetups.length === 0 && <p className="small muted keep">None booked.</p>}
            {meetups.map((m) => (
              <PersonRow key={m.id} item={m} menu={menuFor(m)}
                badge={(
                  <button className="ac-day meetup" onClick={() => showOn(m.date)} title="Show in calendar" aria-label={`Show ${fmtDayLabel(m.date)} in the calendar`}>
                    <b>{fmtDate(m.date, { day: 'numeric' })}</b><small>{DAYS[weekday(m.date)].slice(0, 3)}</small>
                  </button>
                )}
                action={<button className="btn xs soft" onClick={() => setStatus(m, 'done')} aria-label={`Done: meetup with ${m.teacher}`}><Check size={14} /></button>} />
            ))}
          </section>

          <section className="card ac-panel">
            <div className="ac-panel-head"><h3>Counseling hours</h3><button className="btn xs ghost" onClick={() => add('office_hours')} aria-label="Add counseling hours"><Plus size={14} /></button></div>
            {hours.length === 0 && <EmptyState icon={GraduationCap} title="No counseling hours yet." />}
            {hours.map((h) => (
              <PersonRow key={h.id} item={h} menu={menuFor(h)}
                badge={<span className="ac-day"><b>{DAYS[h.day].slice(0, 3)}</b></span>}
                action={<button className="btn xs soft" disabled={busy} onClick={() => book(h)}><CalendarPlus size={14} />Book</button>} />
            ))}
          </section>
        </aside>
      </div>
    </div>
  );
}
