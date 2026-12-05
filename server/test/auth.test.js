import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createFakeSupabase } from './support/fakeSupabase.js';

// XSS hardening: the login session lives in httpOnly cookies.
// These tests run the real Express app on a free port against a fake Supabase.

// Point the real Supabase client at a closed port, so a call the fake doesn't
// cover fails loudly instead of reaching a real project. No .env is loaded.
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_KEY = 'test';
process.env.CLIENT_URL = 'http://localhost:5173';

// Imported after the env is set, because supabase.js reads it on load.
const { setSupabaseForTests } = await import('../src/services/supabase.js');
const { default: app } = await import('../src/app.js');

const CLIENT_URL = 'http://localhost:5173';
let server;
let baseUrl;
let fake;

before(async () => {
  server = app.listen(0); // 0 = any free port
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(() => {
  fake = createFakeSupabase();
  setSupabaseForTests({ admin: fake.admin, authClient: fake.createAuthClient });
});

// ---------- helpers ----------

function call(path, { method = 'GET', cookies, body, headers = {} } = {}) {
  const cookieHeader =
    cookies && Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join('; ');
  const isJson = body !== undefined && typeof body !== 'string';
  return fetch(`${baseUrl}/api${path}`, {
    method,
    headers: {
      ...(isJson && { 'Content-Type': 'application/json' }),
      ...(cookieHeader && { Cookie: cookieHeader }),
      ...headers,
    },
    body: isJson ? JSON.stringify(body) : body,
  });
}

// { ct_access: { value, attrs: ['Max-Age=3600', 'Path=/', ...] }, ... }
function setCookies(res) {
  const cookies = {};
  for (const line of res.headers.getSetCookie()) {
    const [pair, ...attrs] = line.split('; ');
    const i = pair.indexOf('=');
    cookies[pair.slice(0, i)] = { value: pair.slice(i + 1), attrs };
  }
  return cookies;
}

function assertCleared(cookie, name) {
  assert.ok(cookie, `${name} should be cleared`);
  assert.equal(cookie.value, '');
  assert.ok(cookie.attrs.includes('Expires=Thu, 01 Jan 1970 00:00:00 GMT'), `${name} should expire`);
}

function cookiesOf(session) {
  return { ct_access: session.accessToken, ct_refresh: session.refreshToken };
}

function loginBody(email) {
  return { email, password: 'secret123' };
}

// ---------- login ----------

describe('login', () => {
  test('club login sets httpOnly session cookies and returns no tokens', async () => {
    const user = fake.addUser({ email: 'club@ucla.edu', ownsClub: true });
    const res = await call('/auth/club/login', { method: 'POST', body: loginBody('club@ucla.edu') });
    const text = await res.text();

    assert.equal(res.status, 200);
    assert.deepEqual(JSON.parse(text), { user: { id: user.id, email: 'club@ucla.edu', name: '' } });

    const { ct_access: access, ct_refresh: refresh } = setCookies(res);
    for (const cookie of [access, refresh]) {
      assert.ok(cookie.attrs.includes('HttpOnly'));
      assert.ok(cookie.attrs.includes('SameSite=Lax'));
      assert.ok(cookie.attrs.includes('Path=/'));
      assert.ok(!cookie.attrs.includes('Secure'), 'no Secure flag outside production');
      assert.ok(!text.includes(cookie.value), 'the body must not contain a token');
    }
    assert.ok(access.attrs.includes('Max-Age=3600'), 'access cookie lasts as long as the token');
    assert.ok(refresh.attrs.includes('Max-Age=604800'), 'refresh cookie lasts 7 days');
  });

  test('student login sets the same cookies', async () => {
    fake.addUser({ email: 'joe@ucla.edu' });
    const res = await call('/auth/student/login', { method: 'POST', body: loginBody('joe@ucla.edu') });

    assert.equal(res.status, 200);
    assert.deepEqual(Object.keys(setCookies(res)).sort(), ['ct_access', 'ct_refresh']);
  });

  test('cookies get the Secure flag in production', async () => {
    fake.addUser({ email: 'joe@ucla.edu' });
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const res = await call('/auth/student/login', { method: 'POST', body: loginBody('joe@ucla.edu') });
      const cookies = setCookies(res);
      assert.ok(cookies.ct_access.attrs.includes('Secure'));
      assert.ok(cookies.ct_refresh.attrs.includes('Secure'));
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previous;
    }
  });

  test('a club account on student login gets 403 and no cookies', async () => {
    fake.addUser({ email: 'club@ucla.edu', ownsClub: true });
    const res = await call('/auth/student/login', { method: 'POST', body: loginBody('club@ucla.edu') });

    assert.equal(res.status, 403);
    assert.deepEqual(await res.json(), { error: 'This is a club account, use club login instead' });
    assert.deepEqual(res.headers.getSetCookie(), []);
  });

  test('a student account on club login gets 403 and no cookies', async () => {
    fake.addUser({ email: 'joe@ucla.edu' });
    const res = await call('/auth/club/login', { method: 'POST', body: loginBody('joe@ucla.edu') });

    assert.equal(res.status, 403);
    assert.deepEqual(await res.json(), {
      error: 'This is a student account, use student login instead',
    });
    assert.deepEqual(res.headers.getSetCookie(), []);
  });

  test('a wrong password gets 401 and no cookies', async () => {
    fake.addUser({ email: 'joe@ucla.edu' });
    const res = await call('/auth/student/login', {
      method: 'POST',
      body: { email: 'joe@ucla.edu', password: 'wrong-password' },
    });

    assert.equal(res.status, 401);
    assert.deepEqual(res.headers.getSetCookie(), []);
  });
});

// ---------- requests with the session cookies ----------

describe('session cookies on requests', () => {
  test('no cookies: 401 Not logged in', async () => {
    const res = await call('/auth/me');

    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { error: 'Not logged in' });
  });

  test('valid cookies: /me returns the user with clubId and sets no cookies', async () => {
    const user = fake.addUser({ email: 'club@ucla.edu', ownsClub: true });
    const session = fake.startSession(user);
    const res = await call('/auth/me', { cookies: cookiesOf(session) });

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
      user: { id: user.id, email: 'club@ucla.edu', name: '', clubId: `club-${user.id}` },
    });
    assert.deepEqual(res.headers.getSetCookie(), []);
  });

  test('expired access cookie + valid refresh cookie: refreshes without logging out', async () => {
    const user = fake.addUser({ email: 'joe@ucla.edu' });
    const session = fake.startSession(user);
    const oldCookies = cookiesOf(session);
    fake.expireAccessToken(session.accessToken);

    const res = await call('/auth/me', { cookies: oldCookies });

    assert.equal(res.status, 200);
    assert.equal((await res.json()).user.id, user.id);
    assert.equal(fake.refreshCalls, 1);
    const cookies = setCookies(res);
    assert.ok(cookies.ct_access.value && cookies.ct_access.value !== oldCookies.ct_access);
    assert.ok(cookies.ct_refresh.value && cookies.ct_refresh.value !== oldCookies.ct_refresh);
    assert.ok(cookies.ct_access.attrs.includes('HttpOnly'));
  });

  test('only a refresh cookie (the browser dropped the expired access cookie): refreshes', async () => {
    const user = fake.addUser({ email: 'joe@ucla.edu' });
    const session = fake.startSession(user);

    const res = await call('/auth/me', { cookies: { ct_refresh: session.refreshToken } });

    assert.equal(res.status, 200);
    assert.deepEqual(Object.keys(setCookies(res)).sort(), ['ct_access', 'ct_refresh']);
  });

  test('invalid or revoked refresh token: 401 and both cookies cleared', async () => {
    const res = await call('/auth/me', {
      cookies: { ct_access: 'expired-token', ct_refresh: 'revoked-token' },
    });

    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { error: 'Session expired, please log in again' });
    const cookies = setCookies(res);
    assertCleared(cookies.ct_access, 'ct_access');
    assertCleared(cookies.ct_refresh, 'ct_refresh');
  });

  test('Supabase unreachable: 401 but the cookies are kept', async () => {
    const user = fake.addUser({ email: 'joe@ucla.edu' });
    const session = fake.startSession(user);
    fake.down = true;

    const res = await call('/auth/me', { cookies: cookiesOf(session) });

    assert.equal(res.status, 401);
    assert.deepEqual(res.headers.getSetCookie(), [], 'cookies must not be cleared on a network error');
  });

  test('a failed refresh is not reused, so the next request can retry', async () => {
    const user = fake.addUser({ email: 'joe@ucla.edu' });
    const session = fake.startSession(user);
    const cookies = { ct_refresh: session.refreshToken };

    fake.down = true;
    assert.equal((await call('/auth/me', { cookies })).status, 401);
    fake.down = false;
    assert.equal((await call('/auth/me', { cookies })).status, 200);
    assert.equal(fake.refreshCalls, 2);
  });

  test('parallel requests with the same expired session share one refresh', async () => {
    const user = fake.addUser({ email: 'club@ucla.edu', ownsClub: true });
    const session = fake.startSession(user);
    const cookies = cookiesOf(session);
    fake.expireAccessToken(session.accessToken);

    // Like a club page loading events, positions, the club and /me at once.
    const responses = await Promise.all([1, 2, 3, 4].map(() => call('/auth/me', { cookies })));

    assert.deepEqual(responses.map((res) => res.status), [200, 200, 200, 200]);
    assert.equal(fake.refreshCalls, 1, 'only one refresh reaches Supabase');
    const newRefreshTokens = responses.map((res) => setCookies(res).ct_refresh.value);
    assert.equal(new Set(newRefreshTokens).size, 1, 'every response sets the same new tokens');
  });
});

// ---------- POST /auth/session (email verification link) ----------

describe('POST /auth/session', () => {
  test('valid tokens from the link become cookies; the body has only the user', async () => {
    const user = fake.addUser({ email: 'joe@ucla.edu', name: 'Joe' });
    const session = fake.startSession(user);

    const res = await call('/auth/session', {
      method: 'POST',
      body: { access_token: session.accessToken, refresh_token: session.refreshToken },
    });

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { user: { id: user.id, email: 'joe@ucla.edu', name: 'Joe' } });
    const cookies = setCookies(res);
    assert.equal(cookies.ct_access.value, session.accessToken);
    assert.equal(cookies.ct_refresh.value, session.refreshToken);
    assert.ok(cookies.ct_refresh.attrs.includes('HttpOnly'));
  });

  test('missing tokens: 400 and no cookies', async () => {
    const res = await call('/auth/session', { method: 'POST', body: {} });

    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'This verification link is invalid.' });
    assert.deepEqual(res.headers.getSetCookie(), []);
  });

  test('tokens that are not strings: 400 and no cookies', async () => {
    const res = await call('/auth/session', {
      method: 'POST',
      body: { access_token: ['a'], refresh_token: 1 },
    });

    assert.equal(res.status, 400);
    assert.deepEqual(res.headers.getSetCookie(), []);
  });

  test('garbage tokens: 401 and no cookies', async () => {
    const res = await call('/auth/session', {
      method: 'POST',
      body: { access_token: 'garbage', refresh_token: 'garbage' },
    });

    assert.equal(res.status, 401);
    assert.deepEqual(res.headers.getSetCookie(), []);
  });

  test('an expired link: 401 and no cookies, even though its refresh token still works', async () => {
    const user = fake.addUser({ email: 'joe@ucla.edu' });
    const session = fake.startSession(user);
    fake.expireAccessToken(session.accessToken);

    const res = await call('/auth/session', {
      method: 'POST',
      body: { access_token: `expired-${session.accessToken}`, refresh_token: session.refreshToken },
    });

    assert.equal(res.status, 401);
    assert.deepEqual(res.headers.getSetCookie(), []);
    assert.equal(fake.refreshCalls, 0, 'an old link must not be turned into a new session');
  });

  test('a form post from another site (login CSRF) is not read: 400 and no cookies', async () => {
    const user = fake.addUser({ email: 'attacker@ucla.edu' });
    const session = fake.startSession(user);

    const res = await call('/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `access_token=${session.accessToken}&refresh_token=${session.refreshToken}`,
    });

    assert.equal(res.status, 400);
    assert.deepEqual(res.headers.getSetCookie(), []);
  });
});

// ---------- POST /auth/logout ----------

describe('POST /auth/logout', () => {
  test('revokes the session at Supabase and clears both cookies', async () => {
    const user = fake.addUser({ email: 'joe@ucla.edu' });
    const session = fake.startSession(user);
    const cookies = cookiesOf(session);

    const res = await call('/auth/logout', { method: 'POST', cookies });

    assert.equal(res.status, 204);
    assertCleared(setCookies(res).ct_access, 'ct_access');
    assertCleared(setCookies(res).ct_refresh, 'ct_refresh');
    assert.deepEqual(fake.signOutCalls, [{ accessToken: session.accessToken, scope: 'local' }]);

    // The old cookies no longer work, even if someone kept a copy.
    assert.equal((await call('/auth/me', { cookies })).status, 401);
  });

  test('no cookies: still 204 and clears the cookies', async () => {
    const res = await call('/auth/logout', { method: 'POST' });

    assert.equal(res.status, 204);
    assertCleared(setCookies(res).ct_access, 'ct_access');
    assertCleared(setCookies(res).ct_refresh, 'ct_refresh');
    assert.equal(fake.signOutCalls.length, 0);
  });

  test('expired access cookie: still 204 and clears the cookies', async () => {
    const res = await call('/auth/logout', {
      method: 'POST',
      cookies: { ct_access: 'expired-token', ct_refresh: 'old-refresh' },
    });

    assert.equal(res.status, 204);
    assertCleared(setCookies(res).ct_refresh, 'ct_refresh');
  });

  test('Supabase unreachable: still 204 and clears the cookies', async () => {
    const user = fake.addUser({ email: 'joe@ucla.edu' });
    const session = fake.startSession(user);
    fake.down = true;

    const res = await call('/auth/logout', { method: 'POST', cookies: cookiesOf(session) });

    assert.equal(res.status, 204);
    assertCleared(setCookies(res).ct_access, 'ct_access');
  });
});

// ---------- club description routes (their own auth helper) ----------

describe('club description routes', () => {
  test('no cookies: 401 Login required.', async () => {
    const res = await call('/clubs/description');

    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { error: 'Login required.' });
  });

  test('a rejected session: 401 Invalid login session.', async () => {
    const res = await call('/clubs/description', {
      cookies: { ct_access: 'garbage', ct_refresh: 'garbage' },
    });

    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { error: 'Invalid login session.' });
  });

  test('the club owner gets the description with cookies only', async () => {
    const user = fake.addUser({ email: 'club@ucla.edu', ownsClub: true });
    const res = await call('/clubs/description', { cookies: cookiesOf(fake.startSession(user)) });

    assert.equal(res.status, 200);
    assert.equal((await res.json()).id, `club-${user.id}`);
  });

  test('a student account gets 403 Club account required.', async () => {
    const user = fake.addUser({ email: 'joe@ucla.edu' });
    const res = await call('/clubs/description', { cookies: cookiesOf(fake.startSession(user)) });

    assert.equal(res.status, 403);
    assert.deepEqual(await res.json(), { error: 'Club account required.' });
  });
});

// ---------- CORS and security headers ----------

describe('CORS and security headers', () => {
  test('the client origin may send cookies', async () => {
    const res = await call('/health', { headers: { Origin: CLIENT_URL } });

    assert.equal(res.headers.get('access-control-allow-origin'), CLIENT_URL);
    assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
  });

  test('another origin is never allowed', async () => {
    const res = await call('/health', { headers: { Origin: 'https://evil.com' } });

    assert.notEqual(res.headers.get('access-control-allow-origin'), 'https://evil.com');
    assert.notEqual(res.headers.get('access-control-allow-origin'), '*');
  });

  test('another origin fails the preflight for a cookie request', async () => {
    const res = await call('/clubs/description/draft', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://evil.com',
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'content-type',
      },
    });

    assert.notEqual(res.headers.get('access-control-allow-origin'), 'https://evil.com');
  });

  test('the description editor (cross-origin to :4000) passes the preflight', async () => {
    const res = await call('/clubs/description/draft', {
      method: 'OPTIONS',
      headers: {
        Origin: CLIENT_URL,
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'content-type',
      },
    });

    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), CLIENT_URL);
    assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
    assert.match(res.headers.get('access-control-allow-methods'), /PUT/);
  });

  test('every response has the security headers and no X-Powered-By', async () => {
    const res = await call('/health');

    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(
      res.headers.get('content-security-policy'),
      "default-src 'none'; frame-ancestors 'none'",
    );
    assert.equal(res.headers.get('x-powered-by'), null);
  });
});
