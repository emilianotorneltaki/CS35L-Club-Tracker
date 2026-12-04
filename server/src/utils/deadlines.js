// SH5: which timeline dates the server sends for deadline notifications.
//
// Timeline events store only a date (no time or timezone), and "within 48
// hours" depends on where the student is. So the server sends a slightly wider
// range of dates and the client keeps only the ones due within 48 hours of the
// student's own clock (see client/src/lib/deadlines.js).

const DAY_MS = 24 * 60 * 60 * 1000;

function isoDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

// From yesterday to 3 days ahead (UTC), which covers every timezone's
// "today through 2 days from now". Returns { from, to } as YYYY-MM-DD.
export function deadlineDateRange(now = new Date()) {
  const t = now.getTime();
  return { from: isoDate(t - DAY_MS), to: isoDate(t + 3 * DAY_MS) };
}
