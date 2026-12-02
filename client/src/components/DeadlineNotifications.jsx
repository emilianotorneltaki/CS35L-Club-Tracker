import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getDeadlineNotifications } from '../api/notifications.js';
import { useAuth } from '../auth/AuthContext.js';
import { timeLeftLabel, upcomingDeadlines } from '../lib/deadlines.js';

// SH5: deadlines for the student's saved clubs that are due within 48 hours.
// Each one links to the club's page with that deadline marked for highlighting.
export default function DeadlineNotifications() {
  const { token } = useAuth();
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getDeadlineNotifications(token)
      .then((items) => !cancelled && setResult({ items, error: null }))
      .catch((err) => !cancelled && setResult({ items: [], error: err.message }));
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (!result) return null;
  if (result.error) {
    return <p className="status error">Couldn’t load deadline notifications: {result.error}</p>;
  }

  const now = new Date();
  const deadlines = upcomingDeadlines(result.items, now);

  return (
    <section className="deadline-notifications" aria-label="Upcoming deadlines">
      <h2>Upcoming deadlines</h2>
      {deadlines.length === 0 ? (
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
