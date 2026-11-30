import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ClubCard from '../components/ClubCard.jsx';
import { getSavedClubs } from '../api/clubs.js';
import { useAuth } from '../auth/AuthContext.js';

// Saved clubs: every club the logged-in student has saved, newest first.
export default function SavedClubs() {
  const { token } = useAuth();
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getSavedClubs(token)
      .then((clubs) => !cancelled && setResult({ clubs, error: null }))
      .catch((err) => !cancelled && setResult({ clubs: [], error: err.message }));
    return () => {
      cancelled = true;
    };
  }, [token]);

  let content;
  if (!result) {
    content = <p className="status">Loading…</p>;
  } else if (result.error) {
    content = <p className="status error">Couldn’t load your saved clubs: {result.error}</p>;
  } else if (result.clubs.length === 0) {
    content = (
      <p className="status">
        You haven’t saved any clubs yet. <Link to="/clubs">Browse clubs</Link> and
        save the ones you’d like to come back to.
      </p>
    );
  } else {
    content = (
      <ul className="club-list">
        {result.clubs.map((club) => (
          <ClubCard key={club.id} club={club} />
        ))}
      </ul>
    );
  }

  return (
    <main className="page">
      <Link to="/clubs" className="back-link">
        ← Back to search
      </Link>
      <h1 className="page-title">Saved clubs</h1>
      {content}
    </main>
  );
}
