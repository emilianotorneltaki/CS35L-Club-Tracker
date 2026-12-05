import { authenticate, hasSessionCookie } from "../services/session.js";

// Reads the session cookies and sets req.user
// Refreshes expired session on the way
export async function requireAuth(req, res, next) {
  if (!hasSessionCookie(req)) {
    return res.status(401).json({ error: 'Not logged in' });
  }

  const user = await authenticate(req, res); //attaches set-cookie headers when refreshes
  if (!user) return res.status(401).json({ error: 'Session expired, please log in again' });

  req.user = user;
  next();
}
