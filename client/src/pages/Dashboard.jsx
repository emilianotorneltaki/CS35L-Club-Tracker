import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.js';

export default function Dashboard() {
    const { user, logout } = useAuth();

    return (
        <main>
          <h1>Welcome, {user.name || user.email}</h1>

          {user.clubId ? (
              <section>
                  <h2>Club Dashboard</h2>

                  <p>
                      <Link to="/club/description">
                          Edit Club Description
                      </Link>
                  </p>

                  <p>
                      <Link to={`/clubs/${user.clubId}`}>
                          View Public Club Page
                      </Link>
                  </p>
              </section>
          ) : (
              <p>
                  Your saved and submitted club applications
                  will show up here.
              </p>
          )}
          {!user.clubId && (
            <p>
              <Link to="/saved" className="button-link">Saved clubs</Link>
            </p>
          )}
          <button onClick={logout}>Log out</button>
    </main>
  );
}
