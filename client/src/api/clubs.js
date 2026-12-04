// Small wrappers around the /api/clubs endpoints (proxied to Express by Vite).
import { api } from '../api.js';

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

// NH1: modify search to also include categories
export function searchClubs(keyword, signal, categoryIds = []) {
  const params = new URLSearchParams();
  if (keyword) params.set('q', keyword);
  if (categoryIds.length) params.set('categories', categoryIds.join(','));
  const qs = params.toString();
  return getJson(`/api/clubs${qs ? `?${qs}` : ''}`, signal);
}

export function getClub(id, signal) {
  return getJson(`/api/clubs/${encodeURIComponent(id)}`, signal);
}

//SH7: resolves to the new link for the club page
export function addClubLink(clubId, { type, url }, token) {
  return api(`/clubs/${encodeURIComponent(clubId)}/links`, {
    method: 'POST',
    body: { type, url },
    token,
  });
}

// SH6: adds club logo for club owner within session
export function uploadClubLogo(clubId, file, token) {
  const form = new FormData();
  form.append('logo', file);
  return api(`/clubs/${encodeURIComponent(clubId)}/logo`, {
    method: 'POST',
    body: form,
    token,
  });
}

// Saved clubs: the logged-in student's saved clubs, newest first.
export function getSavedClubs(token) {
  return api('/clubs/saved', { token });
}

export function saveClub(clubId, token) {
  return api(`/clubs/${encodeURIComponent(clubId)}/save`, { method: 'POST', token });
}

export function unsaveClub(clubId, token) {
  return api(`/clubs/${encodeURIComponent(clubId)}/save`, { method: 'DELETE', token });
}

// MH9: save the club's application link, status, and explanation.
export function updateApplication(clubId, settings, token) {
  return api(`/clubs/${encodeURIComponent(clubId)}/application`, {
    method: 'PUT',
    body: settings,
    token,
  });
}