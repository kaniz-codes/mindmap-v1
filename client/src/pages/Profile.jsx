import { avatarSrc } from '../components/ui.jsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Flame, Tent, Settings as SettingsIcon, CalendarDays, GraduationCap, Building2, Mail, Layers } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useApi } from '../lib/app.jsx';
import { Field, PageSkeleton } from '../components/ui.jsx';
import { fmtDate } from '../lib/format.js';
import './profile.css';

const YEARS = ['1st year', '2nd year', '3rd year', '4th year', '5th year', "Master's", 'PhD', 'Other'];
const pick = (u) => ({ name: u?.name || '', department: u?.department || '', university: u?.university || '', year: u?.year || '' });

export default function Profile() {
  const { user, loadMe, toast } = useApp();
  const { data: classes } = useApi('/classes');
  const { data: acts } = useApi('/activities');
  const { data: progress } = useApi('/progress');
  const [form, setForm] = useState(() => pick(user));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { setForm(pick(user)); }, [user]);
  if (!user) return <PageSkeleton />;

  const bind = (k) => ({ value: form[k], onChange: (e) => setForm((f) => ({ ...f, [k]: e.target.value })) });
  const dirty = JSON.stringify(form) !== JSON.stringify(pick(user));
  const years = form.year && !YEARS.includes(form.year) ? [form.year, ...YEARS] : YEARS;

  const save = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) { setError('Your name can’t be empty.'); return; }
    setSaving(true);
    try {
      await api.put('/me', form);
      await loadMe();
      toast('Profile saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const activityCount = acts?.activities?.length;
  const streak = progress?.streak;
  const since = user.created_at ? fmtDate(user.created_at.slice(0, 10), { month: 'long', year: 'numeric' }) : null;

  return (
    <div className="page profile-page">
      <div className="page-head">
        <div>
          <h1>Profile</h1>
          <p>Your student information and account details.</p>
        </div>
        <div className="page-actions">
          <Link to="/settings" className="btn sm"><SettingsIcon size={15} />Settings</Link>
        </div>
      </div>

      <section className="card pf-hero">
        <div className="pf-cover" />
        <div className="pf-hero-body">
          <div className="pf-avatar" aria-hidden="true">{avatarSrc(user) ? <img src={avatarSrc(user)} alt="" className="avatar-img" /> : user.name?.[0]?.toUpperCase()}</div>
          <div className="pf-id">
            <h2>{user.name}</h2>
            <div className="pf-role">{[user.year && `${user.year} student`, user.department].filter(Boolean).join(' · ') || 'Student'}</div>
          </div>
        </div>
        <dl className="pf-facts">
          <div><dt><Building2 size={15} />University</dt><dd>{user.university || '—'}</dd></div>
          <div><dt><GraduationCap size={15} />Department</dt><dd>{user.department || '—'}</dd></div>
          <div><dt><Layers size={15} />Year</dt><dd>{user.year || '—'}</dd></div>
          <div><dt><Mail size={15} />Email</dt><dd>{user.email}</dd></div>
          {since && <div><dt><CalendarDays size={15} />Member since</dt><dd>{since}</dd></div>}
        </dl>
      </section>

      <div className="grid cols-3 pf-stats">
        <Link to="/academics?tab=routine" className="card stat pf-stat">
          <span className="pf-stat-icon"><BookOpen size={18} /></span>
          <div><div className="value">{classes ? classes.classes.length : '–'}</div><div className="label">Weekly classes</div></div>
        </Link>
        <Link to="/extracurricular" className="card stat pf-stat">
          <span className="pf-stat-icon"><Tent size={18} /></span>
          <div><div className="value">{activityCount ?? '–'}</div><div className="label">Extracurricular activities</div></div>
        </Link>
        <div className="card stat pf-stat">
          <span className="pf-stat-icon"><Flame size={18} /></span>
          <div><div className="value">{streak ?? '–'}</div><div className="label">Day streak</div></div>
        </div>
      </div>

      <form className="card pf-form" onSubmit={save}>
        <div className="card-head">
          <div><h2>Personal information</h2><span className="sub">Keep your academic details up to date.</span></div>
        </div>
        <div className="form-grid">
          <Field label="Name"><input className="input" autoComplete="name" {...bind('name')} /></Field>
          <Field label="Email" hint="used to sign in"><input className="input" value={user.email} readOnly disabled /></Field>
          <Field label="Department"><input className="input" placeholder="e.g. Computer Science & Engineering" {...bind('department')} /></Field>
          <Field label="University"><input className="input" placeholder="e.g. BUBT" {...bind('university')} /></Field>
          <Field label="Year">
            <select className="select" {...bind('year')}>
              <option value="">Choose…</option>
              {years.map((y) => <option key={y}>{y}</option>)}
            </select>
          </Field>
        </div>
        {error && <div className="form-error" style={{ marginTop: 14 }}>{error}</div>}
        <div className="row pf-actions">
          {dirty && <button type="button" className="btn ghost" onClick={() => setForm(pick(user))}>Discard changes</button>}
          <button type="submit" className="btn primary" disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save profile'}</button>
        </div>
      </form>
    </div>
  );
}
