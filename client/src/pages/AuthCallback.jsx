import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.js';
import '../styles/components/auth.css';

// Supabase sends the verification link back here with the session in the URL hash.
// The hash never reaches the server, so the tokens are posted once to
// /auth/session, which turns them into httpOnly cookies.
export default function AuthCallback() {
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [params] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  const error = accessToken
    ? ''
    : params.get('error_description') || 'This verification link is invalid.';
  const sent = useRef(false);

  useEffect(() => {
    // Take the tokens out of the address bar and this history entry right away.
    if (window.location.hash) {
      const { pathname, search } = window.location;
      window.history.replaceState(window.history.state, '', pathname + search);
    }
    // StrictMode runs effects twice in development; post the tokens only once.
    if (!accessToken || sent.current) return;
    sent.current = true;

    api('/auth/session', {
      method: 'POST',
      body: { access_token: accessToken, refresh_token: refreshToken },
    })
      .then(() => startSession())
      // A rejected link leaves the user logged out, so /dashboard sends them
      // to the login page, as before.
      .catch(() => {})
      .then(() => navigate('/dashboard', { replace: true }));
  }, [accessToken, refreshToken, startSession, navigate]);

  if (error) {
    return (
      <main className="auth-card">
        <h1>Verification failed</h1>
        <p className="error">{error}</p>
        <p>
          <Link to="/signup">Sign up again</Link> or <Link to="/login">log in</Link>
        </p>
      </main>
    );
  }
  return <p className="wrap status">Verifying your email…</p>;
}
