import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ClubCard from '../components/ClubCard.jsx';
import CategoryChips from '../components/CategoryChips.jsx';
import { searchClubs } from '../api/clubs.js';
import { getCategories } from '../api/categories.js';
import { loadRecentSearches, saveRecentSearch } from '../lib/recentSearches.js';
import { useAuth } from '../auth/AuthContext.js';
import '../styles/components/search.css';

const DEBOUNCE_MS = 300;

// "3,1" -> [1,3]
function parseIds(param) {
  return (param ?? '')
    .split(',')
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b);
}

// If a saved login is restored, then remounts per user so each
// student sees their own recent searches
export default function SearchPage() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <main className="page">
        <p className="status">Loading…</p>
      </main>
    );
  }
  return <ClubSearch key={user?.id ?? 'guest'} user={user} />;
}


// MH3: search clubs by keyword (matches name or description).
// NH1: Narrow by categories, clubs matching the most selected 
// categories come first

function ClubSearch({ user}) {
  const isStudent = Boolean(user) && !user.clubId;
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const catsParam = searchParams.get('cats') ?? '';
  const [text, setText] = useState(query);
  // Holds the result for one specific query, so we can tell whether the
  // results on screen are still loading for the current query.
  const [result, setResult] = useState(null);

  const [categories, setCategories] = useState([]);
  const [selected, setSelected] = useState(() => parseIds(catsParam));
  const [recent, setRecent] = useState(() => (isStudent ? loadRecentSearches(user.id) : []));

  // Keep the keyword in the URL (?q=...) so going back from a club page
  // restores the same search. Wait until the user pauses typing.
  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === query) return;
    const timer = setTimeout(() => {
      setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          if (trimmed) next.set('q', trimmed);
          else next.delete('q');
          return next;
        },
        { replace: true },
      );
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, query, setSearchParams]);

  useEffect(() => {
    const key = `${query}|${catsParam}`;
    const controller = new AbortController();
    searchClubs(query, controller.signal, parseIds(catsParam))
      .then((clubs) => setResult({ key, clubs, error: null }))
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setResult({ key, clubs: [], error: err.message });
        }
      });
    return () => controller.abort();
  }, [query, catsParam]);

  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  // Toggle a clicked chip
  function toggle(id) {
    setSelected(cur => (cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]));
  }

  // Runs a category search: puts it in the URL and, for students, saves it
  // to their recent searches (repeating one moves it to the top)
  function runSearch(ids) {
    const sorted = [...ids].sort((a, b) => a - b);
    setSelected(sorted);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (sorted.length) next.set('cats', sorted.join(','));
      else next.delete('cats');
      return next;
    });
    if (isStudent && sorted.length) {
      setRecent(saveRecentSearch(user.id, sorted));
    }
  }

  const nameById = new Map(categories.map((c) => [c.id, c.name]));
  const loading = !result || result.key !== `${query}|${catsParam}`;

  return (
    <main className="page">
      {isStudent && (
        <nav className="student-links">
          <Link to="/dashboard" className="btn btn--secondary">
            Dashboard
          </Link>
          <Link to="/saved" className="btn btn--secondary">
            Saved clubs
          </Link>
        </nav>
      )}
      <h1 className="page-title">Find a club</h1>

      <form className="search-bar" role="search" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="club-search" className="visually-hidden">
          Search clubs
        </label>
        <input
          id="club-search"
          className='input'
          type="search"
          placeholder="Search by name or description"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />
      </form>

      <section className="category-search" aria-label="Search by category">
        <CategoryChips categories={categories} selected={selected} onToggle={toggle} />
        <div className="category-actions">
          <button
            className="btn btn--primary"
            type="button"
            onClick={ () => runSearch(selected)}
            disabled={selected.length === 0}
          >
            Continue
          </button>
          {catsParam && (
            <button type="button" className="btn btn--quiet" onClick={() => runSearch([])}>
              Clear categories
            </button>
          )}
        </div>

        {isStudent && recent.length > 0 && (
          <div className="recent-searches">
            <h2 className="section-heading">Recent searches</h2>
            <ul className='chips'>
              {recent.map(ids => 
                <li key={ids.join(',')}>
                  <button type="button" className="chip chip--recent" onClick={() => runSearch(ids)}>
                    {ids.map(id => nameById.get(id) ?? '?').join(' + ')}
                  </button>
                </li>
              )}
            </ul>
          </div>
        )}
      </section>

      {loading ? (
        <p className="status">Loading…</p>
      ) : result.error ? (
        <p className="status error">Couldn’t load clubs: {result.error}</p>
      ) : result.clubs.length === 0 ? (
        <p className="status">No clubs found</p>
      ) : (
        <ul className="club-list">
          {result.clubs.map((club) => (
            <ClubCard key={club.id} club={club} searchState={searchParams.toString()} />
          ))}
        </ul>
      )}
    </main>
  );
}
