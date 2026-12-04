import { api } from "../api";
// Public reads for a club's timeline events and open positions.
// Writes go through api() in ../api.js with the user's token.

async function getJson(url, signal) {
  const res = await fetch(url, { signal });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return body;
}

export function getClubEvents(id, signal) {
  return getJson(`/api/clubs/${encodeURIComponent(id)}/events`, signal);
}

export function getClubPositions(id, signal) {
  return getJson(`/api/clubs/${encodeURIComponent(id)}/positions`, signal);
}

// ---- Timeline writes (club owner only). Errors carry err.status and err.fields. ----

function eventsPath(clubId, eventId) {
  const base = `/clubs/${encodeURIComponent(clubId)}/events`;
  return eventId ? `${base}/${encodeURIComponent(eventId)}` : base;
}

// Only send the editable fields, never id / club_id / created_at.
function eventBody({ name, date, description }) {
  return { name, date, description };
}

// SH9: returns the new event.
export function createClubEvent(clubId, event, token) {
  return api(eventsPath(clubId), { method: 'POST', body: eventBody(event), token });
}

// SH10: returns the updated event.
export function updateClubEvent(clubId, eventId, event, token) {
  return api(eventsPath(clubId, eventId), { method: 'PUT', body: eventBody(event), token });
}

// SH10: the server answers 204 No Content.
export function deleteClubEvent(clubId, eventId, token) {
  return api(eventsPath(clubId, eventId), { method: 'DELETE', token });
}
