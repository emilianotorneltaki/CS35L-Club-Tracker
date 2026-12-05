import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { AuthContext } from './AuthContext.js';

// The login session lives in httpOnly cookies that page scripts can't read, so
// the app learns who is logged in by asking the server (GET /auth/me).
export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // Goes up on every login and logout, so an older /me answer (like the slow
  // one from page load) can't overwrite what happened after it was sent.
  const version = useRef(0);

  // Ask the server who is logged in. A 401 means nobody.
  const loadUser = useCallback(async () => {
    const sentAt = version.current;
    let nextUser;
    try {
      ({ user: nextUser } = await api('/auth/me'));
    } catch {
      nextUser = null;
    }
    if (sentAt !== version.current) return; // a newer login or logout won
    setUser(nextUser);
    setLoading(false);
  }, []);

  // Called after a login or email verification has set the session cookies.
  const startSession = useCallback(() => {
    version.current += 1;
    return loadUser();
  }, [loadUser]);

  // Revokes the session and clears the cookies on the server. Logs out here
  // even if the server can't be reached.
  const logout = useCallback(async () => {
    version.current += 1;
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // nothing else to do: the user is logged out in this tab either way
    }
    setUser(null);
    setLoading(false);
  }, []);

  // Restore the session on first load.
  useEffect(() => {
    loadUser();
  }, [loadUser]);

  return (
    <AuthContext.Provider value={{ user, loading, startSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
