import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.js';
import DeadlineNotifications from '../components/DeadlineNotifications.jsx';

export default function Dashboard() {
  const { user, logout } = useAuth();

  return (
    <main>
      <h1>Welcome, {user.name || user.email}</h1>

      {user.clubId ? (
        <nav className="dashboard-links">
          <Link to={`/clubs/${user.clubId}`}>View club page</Link>
          <Link to="/club/description">Edit Club Description</Link>
          <Link to={`/clubs/${user.clubId}?tab=timeline`}>Edit timeline</Link>
          <Link to="/club/recruitment">Recruitment settings</Link>
        </nav>
      ) : (
        <>
          <DeadlineNotifications />
          <p>Your saved and submitted club applications will show up here.</p>
          <p>
            <Link to="/saved" className="button-link">Saved clubs</Link>
          </p>
          <p>
            <Link to="/clubs" className="button-link">Search clubs</Link>
          </p>
        </>
      )}

      <button onClick={logout}>Log out</button>
    </main>
  );
}

