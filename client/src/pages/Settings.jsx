import { useEffect, useState } from 'react';
import { Sun, Moon, Clock, KeyRound, Info } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/app.jsx';
import { Field, PageSkeleton } from '../components/ui.jsx';
import { fmtTime } from '../lib/format.js';
import './settings.css';


const dayFields = (p) => ({
  day_start: p.day_start, day_end: p.day_end, sleep_start: p.sleep_start, sleep_end: p.sleep_end,
  preferred_study: p.preferred_study, hours: String((p.max_daily_minutes || 0) / 60), week_start: p.week_start,
  semester_start: p.semester_start || '', semester_end: p.semester_end || '',
});


function Section({ icon: Icon, title, sub, children, tour }) {
  return (
    <section className="card st-section" data-tour={tour}>
      <div className="st-section-head">
        <span className="st-icon"><Icon size={18} /></span>
        <div><h2>{title}</h2>{sub && <p className="small muted">{sub}</p>}</div>
      </div>
      {children}
    </section>
  );
}

function Appearance() {
  const { theme, setTheme } = useApp();
  const opts = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
  ];
  return (
    <Section tour="set-look" icon={Sun} title="Appearance" sub="Light or dark theme.">
      <div className="st-themes" role="radiogroup" aria-label="Theme">
        {opts.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={theme === o.value}
            className={`st-theme ${o.value} ${theme === o.value ? 'active' : ''}`} onClick={() => setTheme(o.value)}>
            <span className="st-preview" aria-hidden="true"><i /><b /><b /></span>
            <span className="row"><o.icon size={15} />{o.label}</span>
          </button>
        ))}
      </div>
    </Section>
  );
}

function YourDay() {
  const { prefs, setPrefs, refresh, toast } = useApp();
  const [v, setV] = useState(() => dayFields(prefs));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setV(dayFields(prefs)); }, [prefs]);

  const bind = (k) => ({ value: v[k], onChange: (e) => setV((s) => ({ ...s, [k]: e.target.value })) });
  const dirty = JSON.stringify(v) !== JSON.stringify(dayFields(prefs));
  const hours = Number(v.hours);

  const save = async (e) => {
    e.preventDefault();
    setError('');
    if (v.day_start >= v.day_end) { setError('Your day has to start before it ends.'); return; }
    if (!(hours > 0 && hours <= 16)) { setError('Max study time should be between 0.5 and 16 hours.'); return; }
    setSaving(true);
    try {
      const { hours: _h, ...rest } = v;
      const { preferences } = await api.put('/me/preferences', { ...rest, week_start: Number(v.week_start), max_daily_minutes: Math.round(hours * 60) });
      setPrefs(preferences);
      refresh();
      toast('Saved. Your free time is recalculated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Section tour="set-day" icon={Clock} title="Your day" sub="Your daily hours, week and semester. Free time is worked out inside these hours.">
      <form onSubmit={save}>
        <div className="form-grid st-day-grid">
          <Field label="Day starts"><input type="time" className="input" {...bind('day_start')} /></Field>
          <Field label="Day ends"><input type="time" className="input" {...bind('day_end')} /></Field>
          <Field label="Sleep from"><input type="time" className="input" {...bind('sleep_start')} /></Field>
          <Field label="Wake up at"><input type="time" className="input" {...bind('sleep_end')} /></Field>
          <Field label="Week starts on">
            <div className="tabs st-week" role="radiogroup" aria-label="Week starts on">
              {[{ value: 0, label: 'Sunday' }, { value: 1, label: 'Monday' }].map((o) => (
                <button key={o.value} type="button" role="radio" aria-checked={Number(v.week_start) === o.value}
                  className={Number(v.week_start) === o.value ? 'active' : ''} onClick={() => setV((s) => ({ ...s, week_start: o.value }))}>
                  {o.label}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Semester starts" hint="optional">
            <input type="date" className="input" {...bind('semester_start')} />
          </Field>
          <Field label="Semester ends" hint="classes stop repeating after this">
            <input type="date" className="input" min={v.semester_start || undefined} {...bind('semester_end')} />
          </Field>
        </div>
        <div className="st-note">
          <Info size={16} />
          <span>
            Free-time detection only looks between <strong>{fmtTime(v.day_start)}</strong> and <strong>{fmtTime(v.day_end)}</strong>,
            skips your sleep hours, and won't plan more than <strong>{hours > 0 ? `${hours}h` : '…'}</strong> of study on one day.
            Auto-scheduling uses the same rules.
          </span>
        </div>
        {error && <div className="form-error" style={{ marginTop: 12 }}>{error}</div>}
        <div className="st-actions">
          {dirty && <button type="button" className="btn ghost" onClick={() => setV(dayFields(prefs))}>Discard</button>}
          <button type="submit" className="btn primary" disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </Section>
  );
}


function Account() {
  const { toast } = useApp();
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwError, setPwError] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  const changePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    if (pw.next.length < 6) { setPwError('Your new password needs at least 6 characters.'); return; }
    if (pw.next !== pw.confirm) { setPwError("The two new passwords don't match."); return; }
    setPwSaving(true);
    try {
      await api.put('/me/password', { current: pw.current, next: pw.next });
      setPw({ current: '', next: '', confirm: '' });
      toast('Password changed.');
    } catch (err) {
      setPwError(err.message);
    } finally {
      setPwSaving(false);
    }
  };


  const bind = (k) => ({ value: pw[k], onChange: (e) => setPw((s) => ({ ...s, [k]: e.target.value })) });

  return (
    <Section icon={KeyRound} title="Account" sub="Change your password.">
      <form onSubmit={changePassword}>
        <h3 className="st-sub">Change password</h3>
        <div className="form-grid st-pw">
          <Field label="Current password"><input type="password" className="input" autoComplete="current-password" {...bind('current')} /></Field>
          <Field label="New password" hint="6+ characters"><input type="password" className="input" autoComplete="new-password" {...bind('next')} /></Field>
          <Field label="Repeat new password"><input type="password" className="input" autoComplete="new-password" {...bind('confirm')} /></Field>
        </div>
        {pwError && <div className="form-error" style={{ marginTop: 12 }}>{pwError}</div>}
        <div className="st-actions">
          <button type="submit" className="btn" disabled={pwSaving || !pw.current || !pw.next}>{pwSaving ? 'Changing…' : 'Change password'}</button>
        </div>
      </form>
    </Section>
  );
}

export default function Settings() {
  const { prefs } = useApp();
  if (!prefs) return <PageSkeleton />;
  return (
    <div className="page settings-page">
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Your daily hours, theme and password.</p>
        </div>
      </div>
      <div className="st-grid">
        <div className="stack st-col">
          <YourDay />
        </div>
        <div className="stack st-col">
          <Appearance />
          <Account />
        </div>
      </div>
    </div>
  );
}
