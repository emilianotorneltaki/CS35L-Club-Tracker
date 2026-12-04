// Client-side copies of the server's validation rules, so the form can say
// which field needs fixing before sending anything. The server checks again.

export const EVENT_DESCRIPTION_MAX = 200;
export const EVENT_NAME_MAX = 80;

export function validateEvent({ name, date, description }) {
  const fields = {};
  const nameLength = name.trim().length;
  if (!nameLength) fields.name = 'Event name is required.';
  else if (nameLength > EVENT_NAME_MAX) {
    fields.name = `Event name must be ${EVENT_NAME_MAX} characters or fewer (currently ${nameLength})`;
  }
  if (!date) fields.date = 'Event date is required.';
  const length = description.trim().length;
  if (length > EVENT_DESCRIPTION_MAX) {
    fields.description = `Description must be ${EVENT_DESCRIPTION_MAX} characters or fewer (currently ${length}).`;
  }
  return fields;
}

export function validatePosition({ title, description }) {
  const fields = {};
  if (!title.trim()) fields.title = 'Position title is required.';
  if (!description.trim()) fields.description = 'Role description is required.';
  return fields;
}

function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Same order as the server: date, then when the event was added, then id.
// (Dates are YYYY-MM-DD and Supabase returns created_at as UTC ISO strings.)
export function sortEvents(events) {
  return [...events].sort(
    (a, b) =>
      compare(a.date, b.date) ||
      compare(a.created_at ?? '', b.created_at ?? '') ||
      compare(a.id, b.id),
  );
}

// "2026-11-20" -> "Fri, Nov 20, 2026". Parsed as a local date so it never
// shifts a day in timezones west of UTC.
export function formatEventDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
