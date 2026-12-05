// Small wrappers around the /api/clubs endpoints (proxied to Express by Vite).
import { api } from '../api.js';

async function getJson(url, signal) {
  const res = await fetch(url, { signal, credentials: 'include' });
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
export function addClubLink(clubId, { type, url }) {
  return api(`/clubs/${encodeURIComponent(clubId)}/links`, {
    method: 'POST',
    body: { type, url },
  });
}

// SH6: adds club logo for club owner within session
export function uploadClubLogo(clubId, file) {
  const form = new FormData();
  form.append('logo', file);
  return api(`/clubs/${encodeURIComponent(clubId)}/logo`, {
    method: 'POST',
    body: form,
  });
}

// Saved clubs: the logged-in student's saved clubs, newest first.
export function getSavedClubs() {
  return api('/clubs/saved');
}

export function saveClub(clubId) {
  return api(`/clubs/${encodeURIComponent(clubId)}/save`, { method: 'POST' });
}

export function unsaveClub(clubId) {
  return api(`/clubs/${encodeURIComponent(clubId)}/save`, { method: 'DELETE' });
}

// MH9: save the club's application link, status, and explanation.
export function updateApplication(clubId, settings) {
  return api(`/clubs/${encodeURIComponent(clubId)}/application`, {
    method: 'PUT',
    body: settings,
  });
}