import { api } from '../api.js';

// SH5: upcoming timeline dates for the logged-in student's saved clubs.
export function getDeadlineNotifications() {
  return api('/notifications/deadlines');
}

// SH5: whether the student gets deadline notifications.
export function getNotificationSettings() {
  return api('/notifications/settings');
}

export function updateNotificationSettings(settings) {
  return api('/notifications/settings', { method: 'PUT', body: settings });
}
