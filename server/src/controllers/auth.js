import { supabase, createAuthClient } from '../services/supabase.js';
import { ACCESS_COOKIE, setSessionCookies, clearSessionCookies } from '../services/session.js';

const UCLA_EMAIL = /^[^\s@]+@ucla\.edu$/i;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
const MIN_PASSWORD_LENGTH = 6;

function readCredentials(body = {}) {
  return {
    name: String(body.name ?? '').trim(),
    email: String(body.email ?? '').trim().toLowerCase(),
    password: String(body.password ?? ''),
  };
}

function toPublicUser(user) {
  return { id: user.id, email: user.email, name: user.user_metadata?.name ?? '' };
}

export async function isClubAccount(userId) {
  const { data, error } = await supabase
    .from('clubs')
    .select('id')
    .eq('owner_id', userId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

// MH1: create the account and email a verification link.
export async function studentSignup(req, res) {
  const { name, email, password } = readCredentials(req.body);

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }
  if (!UCLA_EMAIL.test(email)) {
    return res.status(400).json({ error: 'Only @ucla.edu emails are accepted' });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return res
      .status(400)
      .json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
  }

  const { data, error } = await createAuthClient().auth.signUp({
    email,
    password,
    options: {
      data: { name, role: 'student' },
      emailRedirectTo: `${CLIENT_URL}/auth/callback`,
    },
  });
  if (error) {
    return res.status(400).json({ error: error.message });
  }
  // Supabase returns a user with no identities when the email is already registered.
  if (data.user?.identities?.length === 0) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  res.status(201).json({ message: `Verification link sent to ${email}` });
}

// MH2: log in a verified student.
export async function studentLogin(req, res) {
  const { email, password } = readCredentials(req.body);

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const { data, error } = await createAuthClient().auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === 'email_not_confirmed') {
      return res.status(403).json({ error: 'Please verify your email before logging in' });
    }
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (await isClubAccount(data.user.id)) {
    return res.status(403).json({ error: 'This is a club account, use club login instead' });
  }

  // The session goes into httpOnly cookies; body never contains a token.
  setSessionCookies(res, data.session);
  res.json({ user: toPublicUser(data.user) });
}
//SH7: updated to also return clubId (null for students) so that client knows which club page the user owns
export async function me(req, res) {
  const { data: club, error } = await supabase
    .from('clubs')
    .select('id')
    .eq('owner_id', req.user.id)
    .maybeSingle();
  if (error) return res.status(500).json({ error: error.message });

  res.json({ user: { ...toPublicUser(req.user), clubId: club?.id ?? null } });
}

//MH7: log in a club account
export async function clubLogin(req, res) {
  const { email, password } = readCredentials(req.body);
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const { data, error } = await createAuthClient().auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === 'email_not_confirmed') {
      return res.status(403).json({ error: 'Please verify your email before logging in' });
    }
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (!(await isClubAccount(data.user.id))) {
    return res.status(403).json({ error: 'This is a student account, use student login instead' });
  }

  // The session goes into httpOnly cookies; body never contains a token.
  setSessionCookies(res, data.session);
  res.json({ user: toPublicUser(data.user) });
}

// Email verification: Supabase puts new session in the link's url hash, which never reaches the server
// So callback page posts the token here once.
// express.json() only reads JSON bodies, another site's form can't log into account
export async function createSession(req, res) {
  const { access_token: accessToken, refresh_token: refreshToken } = req.body ?? {};
  if (typeof accessToken !== 'string' || typeof refreshToken !== 'string' || !accessToken || !refreshToken) {
    return res.status(400).json({ error: 'This verification link is invalid.' });
  }

  // to reject any expired and fake tokens
  const { data: checked, error: checkError } = await supabase.auth.getUser(accessToken);
  if (checkError || !checked.user) {
    return res.status(401).json({ error: 'This verification link is invalid.' });
  } 

  const { data, error } = await createAuthClient().auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
  if (error || !data.session) return res.status(401).json({ error: 'This verification link is invalid.' });

  setSessionCookies(res, data.session);
  res.json({ user: toPublicUser(data.session.user) });
}

//Logs out: revoke session at supabase, then clear cookies
export async function logout(req, res) {
  const accessToken = req.cookies?.[ACCESS_COOKIE];
  if (accessToken) {
    try {
      // local ends only this session; still logged in on other devices
      const { error } = await supabase.auth.admin.signOut(accessToken, 'local');
      if (error) console.error('Could not revoke session:', error.message);
    } catch (err) {
      console.error('Could not revoke session:', err.message);
    }
  }
  clearSessionCookies(res);
  res.status(204).end();
}