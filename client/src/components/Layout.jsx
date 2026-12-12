import { avatarSrc } from './ui.jsx';
import { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Home, Tent, User, Settings, LogOut,
  Plus, Moon, Sun, BookOpen, ListTodo, X, GraduationCap, PanelLeftClose, PanelLeftOpen, Sparkles,
} from 'lucide-react';
import { useApp } from '../lib/app.jsx';
import { DialogHost } from './dialogs.jsx';
import Tour from './Tour.jsx';
import WeeklyReview from './WeeklyReview.jsx';
import { play } from '../lib/sound.js';
import { PageSkeleton } from './ui.jsx';
import './layout.css';



const NAV = [
  { to: '/', label: 'Dashboard', icon: Home, end: true },
  { to: '/schedule', label: 'My Schedule', icon: BookOpen },
  { to: '/academics', label: 'Academics', icon: GraduationCap },
  { to: '/extracurricular', label: 'Extracurricular', icon: Tent },
  { to: '/assistant', label: 'Assistant', icon: Sparkles },
];

const ADD_ITEMS = [
  { type: 'class', label: 'Class', icon: BookOpen, color: 'var(--class)' },
  { type: 'task', label: 'Task', icon: ListTodo, color: 'var(--goal)' },
  { type: 'activity', label: 'Extracurricular activity', icon: Tent, color: 'var(--activity)' },
];

function QuickAdd({ open, setOpen, className = '' }) {
  const { openDialog } = useApp();
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open, setOpen]);
  return (
    <div ref={ref} className={`quickadd ${className}`}>
      {open && (
        <div className="quickadd-menu" role="menu">
          <div className="tiny muted strong" style={{ padding: '4px 10px 6px' }}>Add</div>
          {ADD_ITEMS.map((it, i) => (
            <button key={it.type} role="menuitem" style={{ animationDelay: `${i * 30}ms` }} onClick={() => { setOpen(false); openDialog(it.type); }}>
              <span className="qa-icon" style={{ color: it.color }}><it.icon size={17} /></span>{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { user, logout, theme, setTheme } = useApp();
  const [addOpen, setAddOpen] = useState(false);
  const [mobileAdd, setMobileAdd] = useState(false);
  // Icons-only sidebar, remembered on this device.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('mm_sidebar') === 'collapsed');
  const toggleNav = () => setCollapsed((c) => {
    localStorage.setItem('mm_sidebar', c ? 'open' : 'collapsed');
    return !c;
  });
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => { setAddOpen(false); setMobileAdd(false); }, [location.pathname]);

  return (
    <div className={`shell ${collapsed ? 'nav-collapsed' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-top">
          <div className="brand" onClick={() => navigate('/')}>
            <img src="/logo.png" alt="" style={{ borderRadius: 10 }} width={36} height={36} />
            <span>MIND MAP</span>
          </div>
          <button className="nav-toggle" onClick={toggleNav} aria-label={collapsed ? 'Expand menu' : 'Collapse menu'} title={collapsed ? 'Expand menu' : 'Collapse menu'}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>
        <nav className="nav" data-tour="nav">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} aria-label={n.label} title={collapsed ? n.label : undefined} className={({ isActive }) => (isActive ? 'active' : '')}>
              <n.icon size={19} /><span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="nav nav-bottom">
          <NavLink to="/profile" aria-label="Profile" title={collapsed ? 'Profile' : undefined}><User size={19} /><span>Profile</span></NavLink>
          <NavLink to="/settings" aria-label="Settings" title={collapsed ? 'Settings' : undefined}><Settings size={19} /><span>Settings</span></NavLink>
          <button onClick={logout} aria-label="Sign out" title={collapsed ? 'Sign out' : undefined}><LogOut size={19} /><span>Sign out</span></button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <img src="/logo.png" alt="MIND MAP" width={32} height={32} style={{ borderRadius: 9 }} className="topbar-logo" onClick={() => navigate('/')} />
          <div className="grow" />
          <div className="row" style={{ gap: 10, position: 'relative' }}>
            <button className="btn icon" onClick={() => { play('tap'); setTheme(theme === 'dark' ? 'light' : 'dark'); }} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button data-tour="add" className={`btn primary add-btn ${addOpen ? 'open' : ''}`} onClick={() => { play('tap'); setAddOpen((o) => !o); }} aria-expanded={addOpen} aria-haspopup="menu">
              <Plus size={18} className="add-plus" /><span>Add</span>
            </button>
            <QuickAdd open={addOpen} setOpen={setAddOpen} />
            <NavLink to="/profile" className="avatar" aria-label="Profile">{avatarSrc(user) ? <img src={avatarSrc(user)} alt="" className="avatar-img" /> : user?.name?.[0]?.toUpperCase()}</NavLink>
          </div>
        </header>
        <main key={location.pathname.split('/')[1]} className="content">
          <Suspense fallback={<PageSkeleton />}><Outlet /></Suspense>
        </main>
      </div>

      <nav className="bottomnav" aria-label="Main">
        <NavLink to="/" end><Home size={21} /><span>Home</span></NavLink>
        <NavLink to="/schedule"><BookOpen size={21} /><span>Schedule</span></NavLink>
        <button data-tour="add" className={`bn-add ${mobileAdd ? 'open' : ''}`} onClick={() => setMobileAdd((o) => !o)} aria-label="Add"><Plus size={24} /></button>
        <NavLink to="/extracurricular"><Tent size={21} /><span>Clubs</span></NavLink>
        <NavLink to="/more"><User size={21} /><span>Profile</span></NavLink>
      </nav>
      <QuickAdd open={mobileAdd} setOpen={setMobileAdd} className="mobile" />

      <Toasts />
      <DialogHost />
      <Tour />
      <WeeklyReview />
    </div>
  );
}

export function Toasts() {
  const { toasts, dismiss } = useApp();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind} ${t.leaving ? 'out' : ''}`}>
          <span className="grow">{t.message}</span>
          {t.action && <button className="btn xs soft" onClick={() => { dismiss(t.id); t.action.onClick(); }}>{t.action.label}</button>}
          <button className="btn ghost icon xs" onClick={() => dismiss(t.id)} aria-label="Dismiss"><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}

export { NAV };
