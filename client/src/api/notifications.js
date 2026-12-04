import { api } from '../api.js';

// SH5: upcoming timeline dates for the logged-in student's saved clubs.
export function getDeadlineNotifications(token) {
  return api('/notifications/deadlines', { token });
}

// SH5: whether the student gets deadline notifications.
export function getNotificationSettings(token) {
  return api('/notifications/settings', { token });
}

export function updateNotificationSettings(token, settings) {
  return api('/notifications/settings', { method: 'PUT', body: settings, token });
}
