import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { useApp } from './lib/app.jsx';
import Layout from './components/Layout.jsx';
import { PageSkeleton } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import ResetPassword, { ForgotPassword } from './pages/ResetPassword.jsx';

const Onboarding = lazy(() => import('./pages/Onboarding.jsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const RoutineImport = lazy(() => import('./pages/RoutineImport.jsx'));
const Extracurricular = lazy(() => import('./pages/Extracurricular.jsx'));
const Timeline = lazy(() => import('./pages/Timeline.jsx'));
const Academics = lazy(() => import('./pages/Academics.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const More = lazy(() => import('./pages/More.jsx'));
const Assistant = lazy(() => import('./pages/Assistant.jsx'));

function TimelineRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/schedule${search}`} replace />;
}

// The Classes tab moved to Academics; old links still land in the right place.
function ScheduleRoute() {
  const [params] = useSearchParams();
  return params.get('view') === 'classes' ? <Navigate to="/academics?tab=routine" replace /> : <Timeline />;
}

function Protected({ children }) {
  const { user, booting } = useApp();
  const location = useLocation();
  if (booting) return <PageSkeleton />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!user.onboarded && location.pathname !== '/onboarding') return <Navigate to="/onboarding" replace />;
  return children;
}

export default function App() {
  const { user } = useApp();
  return (
    <Suspense fallback={<PageSkeleton />}>
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login mode="login" />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <Login mode="register" />} />
      <Route path="/forgot" element={<ForgotPassword />} />
      <Route path="/reset" element={<ResetPassword />} />
      <Route path="/onboarding" element={<Protected><Onboarding /></Protected>} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="schedule" element={<ScheduleRoute />} />
        <Route path="schedule/import" element={<RoutineImport />} />
        <Route path="academics" element={<Academics />} />
        <Route path="goals" element={<Navigate to="/" replace />} />
        <Route path="goals/:id" element={<Navigate to="/" replace />} />
        <Route path="planner" element={<Navigate to="/" replace />} />
        <Route path="planner/review/:rid" element={<Navigate to="/" replace />} />
        <Route path="extracurricular" element={<Extracurricular />} />
        <Route path="timeline" element={<TimelineRedirect />} />
        <Route path="day" element={<Navigate to="/schedule" replace />} />
        <Route path="week" element={<Navigate to="/schedule?view=week" replace />} />
        <Route path="reminders" element={<Navigate to="/" replace />} />
        <Route path="progress" element={<Navigate to="/#progress" replace />} />
        <Route path="assistant" element={<Assistant />} />
        <Route path="profile" element={<Profile />} />
        <Route path="settings" element={<Settings />} />
        <Route path="search" element={<Navigate to="/" replace />} />
        <Route path="more" element={<More />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}
