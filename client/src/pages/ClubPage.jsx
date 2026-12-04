import ClubSections from '../components/ClubSections.jsx';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { getClub } from '../api/clubs.js';
import { useAuth } from '../auth/AuthContext.js';
import SaveClubButton from '../components/SaveClubButton.jsx';
import ApplySection from '../components/ApplySection.jsx';
import ApplicationSettings from '../components/ApplicationSettings.jsx';
import ClubLinks from '../components/ClubLinks.jsx';
import LogoUploadForm from '../components/LogoUploadForm.jsx';
import ClubLogo from '../components/ClubLogo.jsx';
import ClubCategoriesForm from '../components/ClubCategoriesForm.jsx';
import '../styles/components/club-page.css';


// MH4: a club's page, showing its name and published description.
export default function ClubPage() {
  const { id } = useParams();
  const location = useLocation();
  const [result, setResult] = useState(null);
  const { user } = useAuth();

  // SH7: show a newly added link without reloading the page.
  function handleLinkAdded(link) {
    setResult((prev) => ({
      ...prev,
      club: { ...prev.club, links: [...(prev.club.links ?? []), link] },
    }));
  }

  // MH9: show new application settings without reloading (keeps the links).
  function handleApplicationSaved(updated) {
    setResult((prev) => ({ ...prev, club: { ...prev.club, ...updated } }));
  }

  function handleLogoUploaded(logoUrl) {
    setResult((prev) => ({
      ...prev,
      club: { ...prev.club, logo_url: logoUrl },
    }));
  }

  useEffect(() => {
    const controller = new AbortController();
    getClub(id, controller.signal)
      .then((club) => setResult({ id, club, error: null }))
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setResult({ id, club: null, error: err });
        }
      });
    return () => controller.abort();
  }, [id]);

  // Return to the same search the student came from, if any.
  const fromSearch = location.state?.fromSearch;
  const backTo = fromSearch ? `/clubs?${fromSearch}` : '/clubs';
  const loading = !result || result.id !== id;

  let content;
  if (loading) {
    content = <p className="status">Loading…</p>;
  } else if (result.error?.status === 404) {
    content = <p className="status">Club not found</p>;
  } else if (result.error) {
    content = (
      <p className="status error">Couldn’t load this club: {result.error.message}</p>
    );
  } else {
    const { club } = result;
    const isOwner = Boolean(user?.clubId) && user.clubId === club.id;
    content = (
      <article className="club-page">
        <header className="club-header">
          <ClubLogo name={club.name} logoUrl={club.logo_url} />
          <h1 className="page-title">{club.name}</h1>
        </header>

        {isOwner && (
          <LogoUploadForm
            clubId={club.id}
            onUploaded={handleLogoUploaded}
          />
        )}

        {isOwner && (
          <p>
            <Link to="/club/description">
              Edit Club Description
            </Link>
          </p>
        )}
        {isOwner ? (
          <ClubCategoriesForm clubId={club.id} />
        ) : (
          club.categories?.length > 0 && (
            <p>Categories: {club.categories.map((c) => c.name).join(', ')}</p>
          )
        )}

        <SaveClubButton clubId={club.id} />
        <section className="club-description">
          {club.description ? (
            <p>{club.description}</p>
          ) : (
            <p className="status">This club hasn’t added a description yet.</p>
          )}
        </section>
        <ApplySection club={club} />
        {isOwner && <ApplicationSettings club={club} onSaved={handleApplicationSaved} />}
        <ClubLinks club={club} isOwner={isOwner} onLinkAdded={handleLinkAdded} />
        {club.images?.length > 0 && (
          <div className="club-images">
            {club.images.map((src) => (
              <img key={src} src={src} alt={`${club.name}`} />
            ))}
          </div>
        )}
        <ClubSections clubId={club.id} />
      </article>
    );
  }

  return (
    <main className="page">
      <nav className="page-nav">
        {/* Club accounts reach this page from their dashboard, so send them back there. */}
        {user?.clubId ? (
          <Link to="/dashboard" className="back-link">
            ← Back to dashboard
          </Link>
        ) : (
          <Link to={backTo} className="back-link">
            ← Back to search
          </Link>
        )}
        {/* Logged-in students can jump back to their dashboard (SH5 notifications). */}
        {user && !user.clubId && (
          <Link to="/dashboard" className="btn btn--secondary">
            Dashboard
          </Link>
        )}
      </nav>
      {content}
    </main>
  );
}
