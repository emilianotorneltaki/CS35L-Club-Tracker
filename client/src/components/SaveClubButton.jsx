import { useEffect, useState } from 'react';
import { getSavedClubs, saveClub, unsaveClub } from '../api/clubs.js';
import { useAuth } from '../auth/AuthContext.js';
import '../styles/components/save-club.css';

// Saved clubs: lets a logged-in student save or unsave a club.
// Renders nothing for visitors who aren't logged in and for club accounts.
export default function SaveClubButton({ clubId }) {
  const { user, token } = useAuth();
  const isStudent = Boolean(user) && !user.clubId;
  // null while we're still checking whether this club is already saved.
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isStudent) return;
    let cancelled = false;
    getSavedClubs(token)
      .then((clubs) => {
        if (!cancelled) setSaved(clubs.some((c) => c.id === clubId));
      })
      .catch((err) => {
        if (!cancelled) {
          setSaved(false);
          setError(err.message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isStudent, token, clubId]);

  if (!isStudent) return null;

  async function toggle() {
    setError('');
    setBusy(true);
    try {
      if (saved) {
        await unsaveClub(clubId, token);
        setSaved(false);
      } else {
        await saveClub(clubId, token);
        setSaved(true);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="save-club">
      <button type="button" className="btn btn--secondary" onClick={toggle} disabled={busy || saved === null} aria-pressed={Boolean(saved)}>
        {saved ? '★ Saved' : '☆ Save club'}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
