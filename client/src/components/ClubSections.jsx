import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { getClubEvents, getClubPositions } from '../api/clubContent.js';
import { useAuth } from '../auth/AuthContext.js';
import ClubTimeline from './ClubTimeline.jsx';
import PositionList from './PositionList.jsx';
import '../styles/components/club-sections.css';
import '../styles/components/content-form.css';

const TABS = [
  { id: 'timeline', label: 'Timeline' },
  { id: 'positions', label: 'Open Positions' },
];

// SH1: Students can view a club's timeline and open positions.
// SH8, SH9: Club owners can also add events and edit positions.

// The "Timeline" and "Open Positions" tabs on a club's page. Everyone can
// read them, so students see a club's timeline (SH5 deadline notifications
// link here). The club's own account also gets editing (SH8, SH9): it adds
// events here and edits positions in place.
export default function ClubSections({ clubId }) {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const [result, setResult] = useState(null);

  // The tab lives in the URL (?tab=positions) so other pages can link to it.
  const tab = searchParams.get('tab') === 'positions' ? 'positions' : 'timeline';
  // SH5: a deadline notification links here with ?highlight=<eventId>.
  const highlightId = searchParams.get('highlight');
  const canEdit = Boolean(user?.clubId) && user.clubId === clubId;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([getClubEvents(clubId, signal), getClubPositions(clubId, signal)])
      .then(([events, positions]) => setResult({ clubId, events, positions, error: null }))
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setResult({ clubId, events: [], positions: [], error: err.message });
        }
      });
    return () => controller.abort();
  }, [clubId]);

  function selectTab(next) {
    // Only change the tab; keep other params such as ?highlight= (SH5).
    const params = new URLSearchParams(searchParams);
    if (next === 'timeline') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params, {
      replace: true,
      state: location.state, // keep the "back to search" info
    });
  }

  const loading = !result || result.clubId !== clubId;

  let panel;
  if (loading) {
    panel = <p className="status">Loading…</p>;
  } else if (result.error) {
    panel = <p className="status error">Couldn’t load this section: {result.error}</p>;
  } else if (tab === 'timeline') {
    panel = (
      <ClubTimeline
        clubId={clubId}
        events={result.events}
        highlightId={highlightId}
        canEdit={canEdit}
        onEventsChange={(update) => setResult((r) => ({
           ...r, 
           events: typeof update === 'function' ? update(r.events) : update,
          }))}
      />
    );
  } else {
    panel = (
      <>
        {canEdit && (
          <p className="owner-note">
            Add new positions in <Link to="/club/recruitment">Recruitment settings</Link>.
          </p>
        )}
        <PositionList
          clubId={clubId}
          positions={result.positions}
          canEdit={canEdit}
          onPositionsChange={(positions) => setResult((r) => ({ ...r, positions }))}
        />
      </>
    );
  }

  return (
    <section className="club-sections">
      <div className="tabs" role="tablist" aria-label="Club sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            className={`tab${tab === t.id ? ' active' : ''}`}
            onClick={() => selectTab(t.id)}
          >
            {t.label}
            {t.id === 'positions' && result?.positions.length > 0 && (
              <span className="tab-count count">{result.positions.length}</span>
            )}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {panel}
      </div>
    </section>
  );
}
