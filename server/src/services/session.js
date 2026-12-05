import { supabase, createAuthClient } from './supabase.js';

// The login session lives in two httpOnly cookies, so page scripts can never read it.
export const ACCESS_COOKIE = 'ct_access';
export const REFRESH_COOKIE = 'ct_refresh';

const DEFAULT_ACCESS_SECONDS = 60 * 60; // Supabase's default access token lifetime
const REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // stay logged in for a week
const REFRESH_SHARE_MS = 5 * 1000; //how long late req may reuse a finishd refresh

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    // Browsers drop Secure cookies on http://localhost, so only set it when deployed.
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  };
}

// Stores a Supabase session (from login, email verification, or a refresh).
export function setSessionCookies(res, session) {
  const accessSeconds = session.expires_in ?? DEFAULT_ACCESS_SECONDS;
  res.cookie(ACCESS_COOKIE, session.access_token, {
    ...cookieOptions(),
    maxAge: accessSeconds * 1000,
  });
  res.cookie(REFRESH_COOKIE, session.refresh_token, {
    ...cookieOptions(),
    maxAge: REFRESH_MAX_AGE_MS,
  });
}

export function clearSessionCookies(res) {
  res.clearCookie(ACCESS_COOKIE, cookieOptions());
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
}

export function hasSessionCookie(req) {
  return Boolean(req.cookies?.[ACCESS_COOKIE] || req.cookies?.[REFRESH_COOKIE]);
}

// Returns token -> pending refresh. Parallel req that carry the same expired session share one supabase call
// parallel reqs all get the smae new tokens.
const pendingRefreshes = new Map();
function refreshOnce(refreshToken) {
  let pending = pendingRefreshes.get(refreshToken);
  if (pending) return pending;

  pending = createAuthClient().auth.refreshSession({ refresh_token: refreshToken });
  pendingRefreshes.set(refreshToken, pending);

  const forget = () => pendingRefreshes.delete(refreshToken);
  pending.then(
    ({error}) => (error ? forget() : setTimeout(forget, REFRESH_SHARE_MS).unref()), // keep success briefly
    forget,
  );
  return pending;
}

// Returns logged-in user 
export async function authenticate(req, res) {
  const accessToken = req.cookies?.[ACCESS_COOKIE];
  if (accessToken) {
    const { data, error } = await supabase.auth.getUser(accessToken);
    if (!error && data.user) return data.user;
  }

  const refreshToken = req.cookies?.[REFRESH_COOKIE];
  if (!refreshToken) return null;

  const { data, error } = await refreshOnce(refreshToken);
  if (error || !data.session || !data.user) {
    // A 4xx means the refresh token is invalid or revoked, so stop sending it.
    // Keep the cookies on network or server errors so the next request can retry.
    if (error?.status >= 400 && error.status < 500) clearSessionCookies(res);
    return null;
  }

  setSessionCookies(res, data.session);
  return data.user;
}
