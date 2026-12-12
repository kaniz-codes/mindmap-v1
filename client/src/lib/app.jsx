// App-wide state: session, theme, a data "version" that bumps after every mutation,
// toasts, and openers for the shared dialogs (quick add forms, reschedule).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, setUnauthorizedHandler } from './api.js';
import { play, buzz } from './sound.js';

const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const [booting, setBooting] = useState(true);
  const [version, setVersion] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [theme, setThemeState] = useState(() => localStorage.getItem('mindmap.theme') || 'light');
  const toastId = useRef(0);
  // Tasks finished within a few minutes of each other build a combo (rising pitch, a little cheer).
  const combo = useRef({ n: 0, at: 0 });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('mindmap.theme', theme);
  }, [theme]);

  // Local sign-out (also used when the session expires); signOut also clears the server cookie.
  const logout = useCallback(() => {
    setUser(null);
    setPrefs(null);
  }, []);
  const signOut = useCallback(() => {
    api.post('/auth/logout').catch(() => {});
    logout();
  }, [logout]);

  useEffect(() => setUnauthorizedHandler(logout), [logout]);

  const loadMe = useCallback(async () => {
    const me = await api.get('/me');
    setUser(me.user);
    setPrefs(me.preferences);
    return me;
  }, []);

  // On start, ask the server who we are; the cookie decides.
  useEffect(() => {
    loadMe().catch(() => logout()).finally(() => setBooting(false));
  }, [loadMe, logout]);

  const signIn = useCallback((u) => {
    setUser(u);
    loadMe().catch(() => {});
  }, [loadMe]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const dismiss = useCallback((id) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 200);
  }, []);

  // action: optional { label, onClick } shown as a button in the toast (e.g. Undo).
  const toast = useCallback((message, kind = 'success', ms = 3200, action = null) => {
    const id = ++toastId.current;
    if (kind === 'error') play('error');
    setToasts((list) => [...list.slice(-2), { id, message, kind, action }]);
    setTimeout(() => dismiss(id), ms);
  }, [dismiss]);

  const setTheme = useCallback((t) => {
    setThemeState(t);
    api.put('/me/preferences', { theme: t }).catch(() => {});
  }, []);

  // Untick: back to pending (or missed if its day has passed).
  const uncompleteTask = useCallback(async (task) => {
    try {
      await api.post(`/tasks/${task.id}/uncomplete`);
      play('uncheck');
      refresh();
      toast(`${task.title} is back on your list`, 'info');
    } catch (e) {
      toast(e.message, 'error');
    }
  }, [refresh, toast]);

  // Shared task actions so every page completes/reschedules the same way.
  const completeTask = useCallback(async (task) => {
    const r = await api.post(`/tasks/${task.id}/complete`);
    refresh();
    const now = Date.now();
    combo.current = { n: now - combo.current.at < 10 * 60000 ? combo.current.n + 1 : 1, at: now };
    const n = combo.current.n;
    play('complete', n - 1);
    buzz();
    // One message per completion: streak beats combo beats a plain "done".
    let cheer = null;
    if (r.firstToday && r.streak > 1) {
      setTimeout(() => play('sparkle'), 250);
      cheer = `🔥 Day ${r.streak} streak! First task of the day done.`;
    } else if (n >= 2) {
      cheer = n >= 5 ? `${n} in a row! You're on fire 🔥` : `${n} in a row! Keep going`;
    }
    toast(cheer || `Nice. ${task.title} is done.`, cheer ? 'celebrate' : 'success', 4500, { label: 'Undo', onClick: () => uncompleteTask(task) });
    return r;
  }, [refresh, toast, uncompleteTask]);

  // One tap "Later": move a task to its best free slot, with Undo.
  const pushLater = useCallback(async (task) => {
    try {
      const end = task.scheduled_end || task.end;
      const { suggestions } = await api.get(`/tasks/${task.id}/suggestions${end && task.status !== 'missed' ? `?after=${encodeURIComponent(end)}` : ''}`);
      const best = suggestions[0];
      if (!best) {
        toast('No free time before the deadline. Try moving it by hand.', 'info', 4500);
        return null;
      }
      const from = task.scheduled_start || task.start;
      const fromEnd = task.scheduled_end || task.end;
      await api.post(`/tasks/${task.id}/move`, { start: best.start, end: best.end });
      play('whoosh');
      refresh();
      toast(`Moved to ${best.label}`, 'success', 5000, from ? {
        label: 'Undo',
        onClick: async () => {
          try {
            await api.post(`/tasks/${task.id}/move`, { start: from, end: fromEnd });
            play('undo');
            refresh();
          } catch (e) { toast(e.message, 'error'); }
        },
      } : null);
      return best;
    } catch (e) {
      toast(e.message, 'error');
      return null;
    }
  }, [refresh, toast]);

  const openDialog = useCallback((type, props = {}) => setDialog({ type, props }), []);
  const closeDialog = useCallback(() => setDialog(null), []);

  const value = useMemo(() => ({
    user, prefs, setPrefs, setUser, booting, signIn, logout: signOut, loadMe,
    version, refresh, toast, toasts, dismiss, completeTask, uncompleteTask, pushLater,
    theme, setTheme, dialog, openDialog, closeDialog,
  }), [user, prefs, booting, signIn, signOut, loadMe, version, refresh, toast, toasts, dismiss, completeTask, uncompleteTask, pushLater, theme, setTheme, dialog, openDialog, closeDialog]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

// Fetch a GET endpoint and refetch whenever app data changes.
export function useApi(path, { skip = false } = {}) {
  const { version } = useApp();
  const [state, setState] = useState({ data: null, loading: !skip, error: null });
  const [local, setLocal] = useState(0);
  useEffect(() => {
    if (skip || !path) return;
    let alive = true;
    setState((s) => ({ ...s, loading: !s.data, error: null }));
    api.get(path)
      .then((data) => alive && setState({ data, loading: false, error: null }))
      .catch((error) => alive && setState((s) => ({ ...s, loading: false, error })));
    return () => { alive = false; };
  }, [path, version, local, skip]);
  return { ...state, reload: () => setLocal((n) => n + 1), setData: (fn) => setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })) };
}
