import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getDeadlineNotifications,
  getNotificationSettings,
  updateNotificationSettings,
} from '../api/notifications.js';
import { useAuth } from '../auth/AuthContext.js';
import { timeLeftLabel, upcomingDeadlines } from '../lib/deadlines.js';
import '../styles/components/deadline-notifications.css';

// SH5: deadlines for the student's saved clubs that are due within 48 hours.
// Each one links to the club's page with that deadline marked for highlighting.
// The student can turn these notifications off and back on.
export default function DeadlineNotifications() {
  const { token } = useAuth();
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.all([getNotificationSettings(token), getDeadlineNotifications(token)])
      .then(([settings, items]) => {
        if (!cancelled) setResult({ enabled: settings.deadlineNotifications, items, error: null });
      })
      .catch((err) => {
        if (!cancelled) setResult({ enabled: false, items: [], error: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function toggle(enabled) {
    setSaving(true);
    setSaveError('');
    try {
      await updateNotificationSettings(token, { deadlineNotifications: enabled });
      // Turning them back on needs a fresh list: the server sent none while off.
      const items = enabled ? await getDeadlineNotifications(token) : [];
      setResult({ enabled, items, error: null });
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!result) return null;
  if (result.error) {
    return <p className="status error">Couldn’t load deadline notifications: {result.error}</p>;
  }

  const now = new Date();
  const deadlines = upcomingDeadlines(result.items, now);

  return (
    <section className="deadline-notifications" aria-label="Upcoming deadlines">
      <div className="deadline-header">
        <h2>Upcoming deadlines</h2>
        <label className="deadline-toggle choice">
          <input
            type="checkbox"
            checked={result.enabled}
            disabled={saving}
            onChange={(e) => toggle(e.target.checked)}
          />
          Notify me
        </label>
      </div>
      {saveError && (
        <p className="status error" role="alert">Couldn’t save your setting: {saveError}</p>
      )}
      {!result.enabled ? (
        <p className="status">Deadline notifications are off.</p>
      ) : deadlines.length === 0 ? (
        <p className="status">No deadlines in the next 48 hours for your saved clubs.</p>
      ) : (
        <ul>
          {deadlines.map((d) => (
            <li key={d.id}>
              <Link to={`/clubs/${d.clubId}?highlight=${d.id}`} className="deadline-notification">
                <span className="deadline-club">{d.clubName}</span>
                <span className="deadline-name">{d.name}</span>
                <span className="deadline-time">{timeLeftLabel(d.dueAt, now)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
