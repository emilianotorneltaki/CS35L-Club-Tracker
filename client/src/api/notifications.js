import { api } from '../api.js';

// SH5: upcoming timeline dates for the logged-in student's saved clubs.
export function getDeadlineNotifications(token) {
  return api('/notifications/deadlines', { token });
}
