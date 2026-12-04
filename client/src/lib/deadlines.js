// SH5: decides which saved-club deadlines the student is notified about.

// SH5: decides which saved-club deadlines the student is notified about.

// Deadlines are due at 11:59:59 pm Los Angeles time (UCLA), ...

// Deadlines are due at 11:59:59 pm Los Angeles time (UCLA), for every student,
// wherever they are. Handles daylight saving (PST in winter, PDT in summer).
const DEADLINE_TZ = 'America/Los_Angeles';
const HOUR_MS = 60 * 60 * 1000;
export const NOTIFY_WINDOW_MS = 48 * HOUR_MS;

// How many minutes `tz` is ahead of UTC at `date` (e.g. -480 in PST, -420 in PDT).
function tzOffsetMinutes(date, tz) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(date).map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Math.round((asUtc - date.getTime()) / 60000);
}

export function deadlineDueAt(date) {
  const [y, m, d] = date.split('-').map(Number);
  const wallClock = Date.UTC(y, m - 1, d, 23, 59, 59, 999); // 11:59 pm, as if it were UTC
  const offset = tzOffsetMinutes(new Date(wallClock), DEADLINE_TZ);
  return new Date(wallClock - offset * 60000);              // shift to real LA time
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
