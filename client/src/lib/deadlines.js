// SH5: decides which saved-club deadlines the student is notified about.

const HOUR_MS = 60 * 60 * 1000;
export const NOTIFY_WINDOW_MS = 48 * HOUR_MS;

// A deadline on "2026-12-03" counts as due at the end of that day,
// in the student's own timezone.
export function deadlineDueAt(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999);
}

// Keeps deadlines that haven't passed and are due within 48 hours,
// soonest first. Each one gets a `dueAt` Date added.
export function upcomingDeadlines(items, now = new Date()) {
  const start = now.getTime();
  return items
    .map((item) => ({ ...item, dueAt: deadlineDueAt(item.date) }))
    .filter(({ dueAt }) => dueAt.getTime() > start && dueAt.getTime() - start <= NOTIFY_WINDOW_MS)
    .sort((a, b) => a.dueAt - b.dueAt);
}

// "Due in 5 hours", "Due in 1 hour", "Due in less than an hour".
export function timeLeftLabel(dueAt, now = new Date()) {
  const hours = Math.floor((dueAt.getTime() - now.getTime()) / HOUR_MS);
  if (hours < 1) return 'Due in less than an hour';
  return `Due in ${hours} hour${hours === 1 ? '' : 's'}`;
}
