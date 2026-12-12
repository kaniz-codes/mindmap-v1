// Demo account with a realistic, date-relative semester so every screen has something to show.
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import { db, prefsFor } from './db.js';
import * as T from './lib/time.js';
import { suggestSlots, planAcademicWork } from './lib/scheduler.js';

export const DEMO_EMAIL = 'kaniz@gmail.com';
const DEMO_PASSWORD = 'Kaniz123';

export function seedDemo() {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(DEMO_EMAIL);
  if (existing) db.prepare('DELETE FROM users WHERE id = ?').run(existing.id);

  const today = T.today();
  const d = (n) => T.addDays(today, n);
  const uid = db.prepare(
    'INSERT INTO users (name, email, password_hash, department, university, year, onboarded) VALUES (?,?,?,?,?,?,1)'
  ).run('Kaniz Fatema', DEMO_EMAIL, bcrypt.hashSync(DEMO_PASSWORD, 8), 'Computer Science & Engineering', 'BUBT', '3rd year').lastInsertRowid;
  prefsFor(uid);

  const cls = db.prepare('INSERT INTO classes (user_id, course_code, title, day, start_time, end_time, room, instructor) VALUES (?,?,?,?,?,?,?,?)');
  [
    ['CSE 327', 'Software Engineering', [0, 2], '09:40', '11:10', '301', 'Dr. Rahman'],
    ['CSE 331', 'Microprocessor Interfacing', [1, 3], '11:20', '12:50', '405', 'Dr. Karim'],
    ['MAT 361', 'Discrete Mathematics', [1, 3], '14:00', '15:30', '212', 'Prof. Sultana'],
    ['CSE 373', 'Design & Analysis of Algorithms', [2], '13:00', '14:30', '118', 'Dr. Hasan'],
    ['ENG 105', 'Advanced Writing', [4], '10:00', '11:30', '208', 'Ms. Chowdhury'],
  ].forEach(([code, title, days, s, e, room, who]) => days.forEach((day) => cls.run(uid, code, title, day, s, e, room, who)));

  const task = db.prepare(
    `INSERT INTO tasks (user_id, title, estimated_minutes, scheduled_start, scheduled_end, deadline, priority, status, completed_at, reschedule_count)
     VALUES (?,?,?,?,?,?,?,?,?,?)`
  );
  const hist = db.prepare('INSERT INTO task_history (user_id, task_id, action, from_start, to_start, created_at) VALUES (?,?,?,?,?,?)');
  const past = (title, day, time, minutes, status, deadline = null, priority = 'medium') => {
    const start = T.dt(d(day), time);
    const end = T.addMinutesDt(start, minutes);
    const id = task.run(uid, title, minutes, start, end, deadline, priority, status, status === 'completed' ? end.replace('T', ' ') : null, 0).lastInsertRowid;
    hist.run(uid, id, status, start, null, `${end.replace('T', ' ')}:00`);
    return id;
  };

  // Four weeks of history: mostly done, a few missed recently.
  past('Learn semantic HTML', -27, '19:00', 90, 'completed', null, 'high');
  past('Full diagnostic test', -26, '08:00', 150, 'completed');
  past('Learn Flexbox', -24, '19:00', 90, 'completed', null, 'high');
  past('Collect 20 key papers', -23, '16:00', 120, 'completed');
  past('Learn CSS Grid', -20, '19:00', 90, 'completed', null, 'high');
  past('Reading: skimming and scanning', -19, '08:00', 90, 'completed');
  past('Build a landing page', -18, '19:30', 120, 'completed');
  past('Summarize GNN survey', -17, '16:00', 120, 'missed', d(20));
  past('Variables, types and functions', -14, '19:00', 90, 'completed');
  past('True/False/Not Given practice', -13, '08:00', 90, 'completed');
  past('Compare message-passing methods', -12, '16:00', 120, 'completed');
  past('Arrays, objects and loops', -11, '19:00', 120, 'completed');
  past('DOM and events', -10, '19:00', 120, 'completed');
  past('Listening: maps and diagrams', -9, '08:00', 60, 'completed');
  past('Write the problem statement', -8, '16:00', 90, 'completed');
  past('Async JS and fetch', -7, '19:00', 120, 'completed');
  past('Task 1 report structures', -6, '08:00', 90, 'completed');
  past('Build a to-do app in vanilla JS', -5, '19:00', 150, 'completed');
  past('Set up baseline experiments', -15, '16:00', 150, 'completed');
  past('Components and props', -3, '19:00', 90, 'completed');
  past('Speaking part 2 cue cards', -2, '08:00', 60, 'completed');
  past('React Hooks practice', -1, '20:00', 60, 'missed', d(3), 'high');
  past('Listening section drills', -2, '19:00', 120, 'missed', d(18));
  past('Read 3 recent GNN papers', -3, '16:00', 90, 'missed', d(10));
  past('Daily practice', -1, '08:30', 30, 'completed');

  // Activities, including one that overlaps a class next Monday.
  const act = db.prepare(
    `INSERT INTO activities (user_id, title, category, description, registration_deadline, event_date, start_time, end_time, location, priority, status, notes, completed_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
  );
  const nextWd = (wd) => d(((wd - T.weekday(today) + 7) % 7) || 7);
  act.run(uid, 'Programming Club meetup', 'Club activity', 'Weekly problem-solving session.', null, d(-7), '17:00', '18:30', 'Lab 4', 'medium', 'completed', null, d(-7));
  act.run(uid, 'Blood donation drive', 'Volunteer work', 'Helped at the registration desk.', null, d(-10), '10:00', '13:00', 'Student Center', 'medium', 'completed', null, d(-10));
  act.run(uid, 'Research methods seminar', 'Seminar', 'Talk on reproducible ML research.', null, d(-5), '15:00', '16:30', 'Auditorium', 'low', 'completed', null, d(-5));
  act.run(uid, 'Programming Club meetup', 'Club activity', 'Weekly problem-solving session.', null, nextWd(4), '17:00', '18:30', 'Lab 4', 'medium', 'registered', null, null);
  act.run(uid, 'Friday football', 'Sports', 'Friendly match with the CSE team.', null, nextWd(5), '16:00', '17:30', 'Main field', 'low', 'registered', null, null);
  act.run(uid, 'UI/UX Workshop', 'Workshop', 'Hands-on Figma workshop by the design club.', d(1), d(6), '15:00', '17:00', 'Room 501', 'medium', 'interested', 'Bring a laptop.', null);
  act.run(uid, 'Programming Workshop: Rust basics', 'Workshop', 'Intro to Rust by the systems group.', null, nextWd(1), '15:00', '17:00', 'Lab 2', 'medium', 'registered', null, null);
  act.run(uid, 'Inter-University Programming Contest', 'Competition', 'Team of three, ICPC style.', d(5), d(10), '09:00', '14:00', 'Main campus', 'high', 'interested', 'Ask Tanvir and Mitu to team up.', null);
  act.run(uid, 'Hack the Campus', 'Hackathon', '24-hour student hackathon.', d(6), d(16), '10:00', '20:00', 'Innovation Hub', 'high', 'interested', null, null);
  act.run(uid, 'Career Fair', 'Career fair', 'Tech companies hiring interns.', d(8), d(14), '10:00', '14:00', 'Convention Hall', 'medium', 'upcoming', 'Print resume.', null);

  // A standalone assignment tonight, then future study work placed into real free time.
  task.run(uid, 'React assignment submission', 60, T.dt(today, '19:00'), T.dt(today, '20:00'), d(1), 'high', 'pending', null, 0);
  // Academics: counseling hours, one meetup tomorrow in free time, and three deadlines.
  const acad = db.prepare(
    `INSERT INTO academic_items (user_id, kind, type, title, course_code, teacher, room, due, needs_minutes, date, day, start_time, end_time)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
  );
  acad.run(uid, 'office_hours', null, 'Counseling hours', 'CSE 331', 'Dr. Karim', '405', null, null, null, 1, '16:00', '17:00');
  acad.run(uid, 'office_hours', null, 'Counseling hours', 'CSE 327', 'Dr. Rahman', '301', null, null, null, 2, '15:00', '16:00');
  const [meet] = suggestSlots(uid, { minutes: 30, onlyDate: d(1), limit: 1, distinctDays: false, preferred: 'afternoon' });
  if (meet) acad.run(uid, 'meetup', null, 'Meet Dr. Karim', 'CSE 331', 'Dr. Karim', '405', null, null, d(1), null, meet.start.slice(11), meet.end.slice(11));
  const projectId = acad.run(uid, 'deadline', 'project', 'Microprocessor project demo', 'CSE 331', 'Dr. Karim', null, T.dt(d(10), '23:59'), 360, null, null, null, null).lastInsertRowid;
  acad.run(uid, 'deadline', 'assignment', 'Lab report 4', 'CSE 373', 'Dr. Hasan', null, T.dt(d(5), '23:59'), 180, null, null, null, null);
  acad.run(uid, 'deadline', 'exam', 'Quiz 2', 'CSE 327', 'Dr. Rahman', '301', T.dt(d(8), '09:40'), null, null, null, null, null);
  const doneId = task.run(uid, 'CSE 331: Microprocessor project demo', 120, T.dt(d(-2), '19:00'), T.dt(d(-2), '21:00'), T.dt(d(10), '23:59'), 'medium', 'completed', d(-2), 0).lastInsertRowid;
  db.prepare('UPDATE tasks SET academic_id = ? WHERE id = ?').run(projectId, doneId);
  planAcademicWork(uid, db.prepare('SELECT * FROM academic_items WHERE id = ?').get(projectId));
  const future = [
    ['State and hooks', 120, 'high', 'evening'],
    ['Task 2 essay practice', 90, 'medium', 'morning'],
    ['Run main experiments', 150, 'medium', 'afternoon'],
    ['Effects and data fetching', 120, 'medium', 'evening'],
    ['Speaking mock interview', 60, 'medium', 'morning'],
    ['Analyze results', 120, 'medium', 'afternoon'],
    ['Build a React weather app', 180, 'medium', 'evening'],
    ['Full timed mock test', 170, 'medium', 'morning'],
    ['Ablation study', 150, 'medium', 'afternoon'],
    ['Context and reducers', 120, 'medium', 'evening'],
    ['Review mistakes and weak areas', 90, 'low', 'morning'],
    ['Draft introduction and related work', 150, 'medium', 'afternoon'],
    ['Testing React components', 120, 'low', 'evening'],
    ['Draft method and results', 180, 'medium', 'afternoon'],
    ['Build a portfolio site', 180, 'medium', 'evening'],
  ];
  let cursor = T.dt(d(1), '00:00');
  for (const [title, minutes, priority, preferred] of future) {
    const [slot] = suggestSlots(uid, { minutes, priority, preferred, notBefore: cursor, limit: 1, horizonDays: 45, distinctDays: false });
    if (!slot) continue;
    task.run(uid, title, minutes, slot.start, slot.end, T.addDays(slot.date, 4), priority, 'pending', null, 0);
    cursor = T.addMinutesDt(slot.end, 20 * 60);
  }

  return uid;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seedDemo();
  console.log(`Seeded ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}
