// Shared dialogs opened through useApp().openDialog(type, props).
// Types: 'class' | 'task' | 'activity' | 'reschedule' | 'academic'
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, CalendarClock, Scissors, AlertTriangle, Clock, CalendarDays, Moon, Sun, Feather, Flame, Flag, Check } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/app.jsx';
import { Modal, Field, Spinner, PriorityBadge } from './ui.jsx';
import { DAYS, cap, fmtDuration, fmtDue, fmtSlot, fmtDate, fmtDayLabel, fmtTime, today, addMinutesDt } from '../lib/format.js';
import './dialogs.css';

export const ACTIVITY_CATEGORIES = ['Club activity', 'Competition', 'Workshop', 'Seminar', 'Hackathon', 'Volunteer work', 'Sports', 'Cultural event', 'Career fair', 'Other'];
export const ACTIVITY_STATUSES = ['interested', 'registered', 'upcoming', 'completed', 'cancelled'];

function useForm(initial) {
  const [v, setV] = useState(initial);
  const bind = (k) => ({ value: v[k] ?? '', onChange: (e) => setV((s) => ({ ...s, [k]: e.target.value })) });
  return [v, setV, bind];
}

function Footer({ onClose, saving, label = 'Save', onDelete }) {
  return (
    <>
      {onDelete && <button type="button" className="btn danger" onClick={onDelete} style={{ marginRight: 'auto' }}>Delete</button>}
      <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
      <button type="submit" form="dialog-form" className="btn primary" disabled={saving}>{saving ? 'Saving…' : label}</button>
    </>
  );
}

function useSubmit(fn) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const submit = async (e) => {
    e?.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };
  return { saving, error, submit };
}

export function ClassDialog({ initial, onClose, onSaved }) {
  const { refresh, toast } = useApp();
  const editing = !!initial?.id;
  const [v, , bind] = useForm({ course_code: '', title: '', day: String(new Date().getDay()), start_time: '09:00', end_time: '10:30', room: '', instructor: '', recurring: 'weekly', ...initial, class_date: initial?.class_date || today() });
  const { saving, error, submit } = useSubmit(async () => {
    const body = { ...v, day: Number(v.day) };
    const r = editing ? await api.put(`/classes/${initial.id}`, body) : await api.post('/classes', body);
    refresh();
    const when = { once: `on ${fmtDate(r.class.class_date, { weekday: 'short', month: 'short', day: 'numeric' })}`, daily: 'every day' }[r.class.recurring] || `every ${DAYS[r.class.day]}`;
    toast(editing ? 'Class updated' : `${r.class.course_code} added ${when}`);
    onSaved?.(r.class);
    onClose();
  });
  const del = async () => {
    await api.del(`/classes/${initial.id}`);
    refresh();
    toast('Class removed', 'info');
    onClose();
  };
  return (
    <Modal title={editing ? 'Edit class' : 'Add a class'} onClose={onClose} footer={<Footer onClose={onClose} saving={saving} onDelete={editing ? del : null} label={editing ? 'Save' : 'Add class'} />}>
      <form id="dialog-form" onSubmit={submit} className="form-grid">
        {error && <div className="form-error full">{error}</div>}
        <Field label="Course code"><input className="input" placeholder="CSE 327" autoFocus {...bind('course_code')} required /></Field>
        <Field label="Course title"><input className="input" placeholder="Software Engineering" {...bind('title')} /></Field>
        <Field label="Repeats">
          <select className="select" {...bind('recurring')}>
            <option value="once">Once</option>
            <option value="daily">Every day</option>
            <option value="weekly">Every week</option>
          </select>
        </Field>
        {v.recurring === 'once' && <Field label="Date"><input type="date" className="input" {...bind('class_date')} required /></Field>}
        {v.recurring === 'weekly' && (
          <Field label="Day">
            <select className="select" {...bind('day')}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
          </Field>
        )}
        {v.recurring === 'daily' && <Field label="Day"><input className="input" value="Every day" disabled /></Field>}
        <Field label="Starts"><input type="time" className="input" {...bind('start_time')} required /></Field>
        <Field label="Ends"><input type="time" className="input" {...bind('end_time')} required /></Field>
        <Field label="Room"><input className="input" placeholder="301" {...bind('room')} /></Field>
        <Field label="Instructor"><input className="input" placeholder="Dr. Rahman" {...bind('instructor')} /></Field>
      </form>
    </Modal>
  );
}

export function TaskDialog({ initial, onClose, onSaved }) {
  const { refresh, toast } = useApp();
  const editing = !!initial?.id;
  const [v, setV, bind] = useForm({
    title: '', description: '', estimated_minutes: 60, priority: 'medium',
    when: editing && initial.scheduled_start ? 'pick' : 'auto', date: initial?.scheduled_start?.slice(0, 10) || today(), time: initial?.scheduled_start?.slice(11, 16) || '18:00',
    ...initial,
    deadline: initial?.deadline?.slice(0, 10) || '',
  });
  const { saving, error, submit } = useSubmit(async () => {
    const minutes = Number(v.estimated_minutes);
    const body = {
      title: v.title, description: v.description, estimated_minutes: minutes, deadline: v.deadline || null,
      priority: v.priority,
    };
    if (v.when === 'pick') {
      body.scheduled_start = `${v.date}T${v.time}`;
      body.scheduled_end = addMinutesDt(body.scheduled_start, minutes);
    } else if (v.when === 'none') {
      body.scheduled_start = null;
      body.scheduled_end = null;
    }
    let r;
    if (editing) r = await api.put(`/tasks/${initial.id}`, body);
    else r = await api.post('/tasks', { ...body, auto_schedule: v.when === 'auto' });
    refresh();
    if (!editing && v.when === 'auto') {
      toast(r.placement ? `Placed in your free time: ${fmtSlot(r.placement.start, r.placement.end)}` : 'Saved. No free slot before the deadline yet.', r.placement ? 'success' : 'info');
    } else toast(editing ? 'Task updated' : 'Task added');
    onSaved?.(r.task);
    onClose();
  });
  const del = async () => {
    await api.del(`/tasks/${initial.id}`);
    refresh();
    toast('Task deleted', 'info');
    onClose();
  };
  return (
    <Modal title={editing ? 'Edit task' : 'Add a task'} onClose={onClose} footer={<Footer onClose={onClose} saving={saving} onDelete={editing ? del : null} label={editing ? 'Save' : 'Add task'} />}>
      <form id="dialog-form" onSubmit={submit} className="form-grid">
        {error && <div className="form-error full">{error}</div>}
        <Field label="Task" full><input className="input" placeholder="React assignment submission" autoFocus {...bind('title')} required /></Field>
        <Field label="Estimated time">
          <select className="select" {...bind('estimated_minutes')}>
            {[15, 30, 45, 60, 90, 120, 150, 180, 240].map((m) => <option key={m} value={m}>{fmtDuration(m)}</option>)}
          </select>
        </Field>
        <Field label="Deadline"><input type="date" className="input" {...bind('deadline')} /></Field>
        <Field label="Priority">
          <select className="select" {...bind('priority')}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select>
        </Field>
        <Field label="When" full>
          <div className="row wrap">
            {[['auto', 'Find a free slot for me'], ['pick', 'I\'ll pick a time'], ['none', 'Not scheduled']].map(([k, l]) => (
              <button type="button" key={k} className={`chip ${v.when === k ? 'active' : ''}`} onClick={() => setV((s) => ({ ...s, when: k }))}>{l}</button>
            ))}
          </div>
        </Field>
        {v.when === 'pick' && (
          <>
            <Field label="Date"><input type="date" className="input" {...bind('date')} /></Field>
            <Field label="Start"><input type="time" className="input" {...bind('time')} /></Field>
          </>
        )}
        <Field label="Notes" full><textarea className="textarea" rows={2} {...bind('description')} /></Field>
      </form>
    </Modal>
  );
}

export function ActivityDialog({ initial, onClose, onSaved }) {
  const { refresh, toast } = useApp();
  const editing = !!initial?.id;
  const [v, , bind] = useForm({
    title: '', category: 'Club activity', description: '', registration_deadline: '', event_date: '', start_time: '', end_time: '',
    location: '', priority: 'medium', status: 'interested', notes: '', ...initial,
  });
  const { saving, error, submit } = useSubmit(async () => {
    const body = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === '' ? null : x]));
    const r = editing ? await api.put(`/activities/${initial.id}`, body) : await api.post('/activities', body);
    refresh();
    if (r.conflicts?.length) {
      const c = r.conflicts[0];
      toast(`Saved, but it overlaps ${c.title} by ${fmtDuration(c.overlapMinutes)}`, 'error', 5000);
    } else toast(editing ? 'Activity updated' : 'Activity added');
    onSaved?.(r.activity);
    onClose();
  });
  const del = async () => {
    await api.del(`/activities/${initial.id}`);
    refresh();
    toast('Activity removed', 'info');
    onClose();
  };
  return (
    <Modal wide title={editing ? 'Edit activity' : 'Add an activity'} onClose={onClose} footer={<Footer onClose={onClose} saving={saving} onDelete={editing ? del : null} label={editing ? 'Save' : 'Add activity'} />}>
      <form id="dialog-form" onSubmit={submit} className="form-grid">
        {error && <div className="form-error full">{error}</div>}
        <Field label="Activity" full><input className="input" placeholder="Programming Club meetup" autoFocus {...bind('title')} required /></Field>
        <Field label="Category"><select className="select" {...bind('category')}>{ACTIVITY_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Status">
          <select className="select" {...bind('status')}>{ACTIVITY_STATUSES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select>
        </Field>
        <Field label="Event date"><input type="date" className="input" {...bind('event_date')} /></Field>
        <Field label="Registration deadline" hint="optional"><input type="date" className="input" {...bind('registration_deadline')} /></Field>
        <Field label="Starts"><input type="time" className="input" {...bind('start_time')} /></Field>
        <Field label="Ends"><input type="time" className="input" {...bind('end_time')} /></Field>
        <Field label="Location"><input className="input" placeholder="Lab 4" {...bind('location')} /></Field>
        <Field label="Priority">
          <select className="select" {...bind('priority')}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select>
        </Field>
        <Field label="Description" full><textarea className="textarea" rows={2} {...bind('description')} /></Field>
        <Field label="Notes" full><input className="input" placeholder="Bring a laptop" {...bind('notes')} /></Field>
      </form>
    </Modal>
  );
}

export function AcademicDialog({ initial, kind = 'deadline', onClose }) {
  const { refresh, toast } = useApp();
  const navigate = useNavigate();
  const editing = !!initial?.id;
  const [courses, setCourses] = useState([]);
  useEffect(() => {
    api.get('/classes').then((r) => setCourses([...new Set(r.classes.map((c) => c.course_code))])).catch(() => {});
  }, []);
  const [v, setV, bind] = useForm({
    kind, type: 'assignment', title: '', course_code: '', teacher: '', room: '', due_date: '', due_time: '23:59', hours: '',
    date: today(), day: 0, start_time: '', end_time: '', notes: '',
    ...initial,
    ...(initial?.due ? { due_date: initial.due.slice(0, 10), due_time: initial.due.slice(11) } : {}),
    ...(initial?.needs_minutes ? { hours: initial.needs_minutes / 60 } : {}),
  });
  const { saving, error, submit } = useSubmit(async () => {
    const body = {
      kind: v.kind, title: v.title, course_code: v.course_code || null, teacher: v.teacher || null, room: v.room || null, notes: v.notes || null,
      ...(v.kind === 'deadline' ? { type: v.type, due: v.due_date ? `${v.due_date}T${v.due_time || '23:59'}` : null, needs_minutes: v.hours ? Math.round(Number(v.hours) * 60) : null } : {}),
      ...(v.kind === 'meetup' ? { date: v.date, start_time: v.start_time, end_time: v.end_time } : {}),
      ...(v.kind === 'office_hours' ? { day: Number(v.day), start_time: v.start_time, end_time: v.end_time } : {}),
    };
    const r = editing ? await api.put(`/academics/${initial.id}`, body) : await api.post('/academics', body);
    refresh();
    const c = r.conflicts?.[0];
    const show = r.item.kind === 'meetup' ? { label: 'Show', onClick: () => navigate(`/academics?date=${r.item.date}`) } : undefined;
    if (c) toast(`Saved, but it overlaps ${c.title} by ${fmtDuration(c.overlapMinutes)}`, 'error', 6000, show);
    else toast(editing ? 'Saved' : 'Added', 'success', show ? 6000 : undefined, show);
    onClose();
  });
  const del = async () => {
    await api.del(`/academics/${initial.id}`);
    refresh();
    toast('Removed', 'info');
    onClose();
  };
  const courseField = (
    <>
      <input className="input" list="ac-courses" placeholder="CSE 331" {...bind('course_code')} />
      <datalist id="ac-courses">{courses.map((c) => <option key={c} value={c} />)}</datalist>
    </>
  );
  return (
    <Modal wide title={editing ? 'Edit' : 'Add to Academics'} onClose={onClose}
      footer={<Footer onClose={onClose} saving={saving} onDelete={editing ? del : null} label={editing ? 'Save' : 'Add'} />}>
      <form id="dialog-form" onSubmit={submit} className="form-grid">
        {error && <div className="form-error full">{error}</div>}
        {!editing && (
          <Field label="What is it?" full>
            <div className="row wrap">
              {ACADEMIC_KINDS.map(([k, l]) => (
                <button type="button" key={k} className={`chip ${v.kind === k ? 'active' : ''}`} onClick={() => setV((s) => ({ ...s, kind: k }))}>{l}</button>
              ))}
            </div>
          </Field>
        )}
        {v.kind === 'deadline' ? (
          <>
            <Field label="Title" full><input className="input" placeholder="Microprocessor project demo" autoFocus {...bind('title')} required /></Field>
            <Field label="Type" full>
              <div className="row wrap">
                {DEADLINE_TYPES.map((k) => (
                  <button type="button" key={k} className={`chip ${v.type === k ? 'active' : ''}`} onClick={() => setV((s) => ({ ...s, type: k }))}>{cap(k)}</button>
                ))}
              </div>
            </Field>
            <Field label="Course" hint="optional">{courseField}</Field>
            <Field label="Work needed" hint="hours, optional"><input type="number" className="input" min={0.25} max={100} step={0.25} placeholder="6" {...bind('hours')} /></Field>
            <Field label="Due date"><input type="date" className="input" min={editing ? undefined : today()} {...bind('due_date')} required /></Field>
            <Field label="Due time"><input type="time" className="input" {...bind('due_time')} /></Field>
          </>
        ) : (
          <>
            <Field label="Teacher"><input className="input" placeholder="Dr. Karim" autoFocus {...bind('teacher')} required /></Field>
            <Field label="Course" hint="optional">{courseField}</Field>
            {v.kind === 'meetup'
              ? <Field label="Date"><input type="date" className="input" min={editing ? undefined : today()} {...bind('date')} required /></Field>
              : <Field label="Day"><select className="select" {...bind('day')}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></Field>}
            <Field label="Room" hint="optional"><input className="input" placeholder="405" {...bind('room')} /></Field>
            <Field label="Start"><input type="time" className="input" {...bind('start_time')} required /></Field>
            <Field label="End"><input type="time" className="input" {...bind('end_time')} required /></Field>
          </>
        )}
      </form>
    </Modal>
  );
}

// The server explains each slot in words; show each reason as an icon, with the words as its tooltip.
function reasonIcon(r) {
  const days = r.match(/leaves (\d+) day/);
  if (days) return { icon: Flag, text: `${days[1]}d spare`, tone: 'ok' };
  if (r.includes('study time')) return { icon: /evening|night/.test(r) ? Moon : Sun, tone: 'ok' };
  if (r.includes('light day') || r.includes('nothing else planned')) return { icon: Feather, tone: 'ok' };
  if (r.includes('busy day')) return { icon: Flame, tone: 'warn' };
  if (r.includes('close to the deadline')) return { icon: AlertTriangle, tone: 'warn' };
  return null;
}

// Missed or unwanted slot → ranked free slots from the backend, split if nothing fits, risk if time runs out.
export function RescheduleDialog({ task: initialTask, onClose }) {
  const { refresh, toast } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [picked, setPicked] = useState(0);
  const [manual, setManual] = useState(false);
  const [manualAt, setManualAt] = useState({ date: today(), time: '18:00' });
  const [newDeadline, setNewDeadline] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api.get(`/tasks/${initialTask.id}/suggestions`).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [initialTask.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn, msg) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      refresh();
      toast(msg);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const t = data?.task || initialTask;
  const s = data?.suggestions || [];

  return (
    <Modal wide title="Pick a new time" onClose={onClose}
      footer={data && (
        <>
          <button className="btn" onClick={() => setManual((m) => !m)}><CalendarDays size={16} />Other time</button>
          {s.length > 0 && (
            <button className="btn primary" disabled={busy} onClick={() => run(() => api.post(`/tasks/${t.id}/move`, { start: s[picked].start, end: s[picked].end }), `Task moved to ${s[picked].label}`)}>
              <CalendarClock size={16} />Move
            </button>
          )}
        </>
      )}>
      <div className="stack">
        <div className="row wrap" style={{ gap: 16 }}>
          <div className="grow row slot-task">
            {t.status === 'missed' && <span className="badge danger">Missed</span>}
            <span className="item-title">{t.title}</span>
          </div>
          <div className="row small"><Clock size={15} className="muted" />{fmtDuration(t.estimated_minutes)}</div>
          <div className="row small"><CalendarDays size={15} className="muted" />{t.deadline ? fmtDue(t.deadline) : 'No deadline'}</div>
          <PriorityBadge priority={t.priority} />
        </div>
        {error && <div className="form-error">{error}</div>}
        {!data && !error && <Spinner label="Finding free time…" />}

        {data?.risk && (
          <div className="conflict">
            <div className="row" style={{ marginBottom: 6 }}><AlertTriangle size={18} color="var(--danger)" /><strong>Deadline at risk</strong></div>
            <p className="small">Needs {fmtDuration(data.risk.requiredMinutes)}, but only {fmtDuration(data.risk.availableMinutes)} is free before the deadline.</p>
            <div className="row wrap" style={{ marginTop: 10 }}>
              <input type="date" className="input sm" style={{ width: 160 }} min={today()} value={newDeadline} onChange={(e) => setNewDeadline(e.target.value)} />
              <button className="btn sm" disabled={!newDeadline || busy} onClick={() => run(() => api.put(`/tasks/${t.id}`, { deadline: newDeadline }), 'Deadline extended')}>Extend deadline</button>
              <button className="btn sm" onClick={() => { onClose(); navigate('/schedule?view=week'); }}>Reduce lower-priority tasks</button>
            </div>
          </div>
        )}

        {s.length > 0 && (
          <div className="slot-grid" role="radiogroup" aria-label="Free times">
            {s.map((o, i) => (
              <button key={o.start} role="radio" aria-checked={i === picked} onClick={() => setPicked(i)}
                className={`slot-tile ${i === picked ? 'picked' : ''}`} title={o.reasons.join(' · ')}>
                {i === 0 && <span className="slot-best"><Sparkles size={11} />Best</span>}
                {i === picked && <span className="slot-check"><Check size={12} /></span>}
                <span className="slot-day">{fmtDayLabel(o.start)}</span>
                <span className="slot-date">{fmtDate(o.start)}</span>
                <span className="slot-time">{fmtTime(o.start)}</span>
                <span className="slot-end">to {fmtTime(o.end)}</span>
                <span className="slot-why">
                  {o.reasons.map((r) => [r, reasonIcon(r)]).filter(([, x]) => x).map(([r, { icon: Icon, text, tone }]) => (
                    <span key={r} className={`slot-reason ${tone}`} title={r}><Icon size={13} />{text}</span>
                  ))}
                </span>
              </button>
            ))}
          </div>
        )}

        {data && !s.length && data.split && (
          <div className="card flat" style={{ background: 'var(--surface-2)' }}>
            <div className="row" style={{ marginBottom: 8 }}><Scissors size={17} /><strong>No single slot fits {fmtDuration(t.estimated_minutes)}</strong></div>
            {data.split.chunks.length > 1 ? (
              <>
                <p className="small muted" style={{ marginBottom: 10 }}>Split it into {data.split.chunks.length} parts instead?</p>
                <div className="stack tight">
                  {data.split.chunks.map((c) => <div key={c.start} className="free"><strong>{fmtDuration(c.minutes)}</strong>{c.label}</div>)}
                </div>
                {!data.split.possible && <p className="small" style={{ color: 'var(--danger-text)', marginTop: 8 }}>Still {fmtDuration(data.split.missingMinutes)} short before the deadline.</p>}
                <button className="btn primary sm" style={{ marginTop: 12 }} disabled={busy}
                  onClick={() => run(() => api.post(`/tasks/${t.id}/split`, { chunks: data.split.chunks }), `Split into ${data.split.chunks.length} parts`)}>
                  Split task
                </button>
              </>
            ) : <p className="small muted">There isn't enough free time before the deadline. Extend it or move something else.</p>}
          </div>
        )}

        {manual && (
          <div className="row wrap">
            <input type="date" className="input sm" style={{ width: 170 }} value={manualAt.date} min={today()} onChange={(e) => setManualAt((m) => ({ ...m, date: e.target.value }))} />
            <input type="time" className="input sm" style={{ width: 130 }} value={manualAt.time} onChange={(e) => setManualAt((m) => ({ ...m, time: e.target.value }))} />
            <button className="btn sm primary" disabled={busy}
              onClick={() => run(() => api.post(`/tasks/${t.id}/move`, { start: `${manualAt.date}T${manualAt.time}` }), 'Task moved')}>
              Move here
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}

const DIALOGS = { class: ClassDialog, task: TaskDialog, activity: ActivityDialog, reschedule: RescheduleDialog, academic: AcademicDialog };

export function DialogHost() {
  const { dialog, closeDialog } = useApp();
  if (!dialog) return null;
  const C = DIALOGS[dialog.type];
  return C ? <C {...dialog.props} onClose={closeDialog} /> : null;
}
