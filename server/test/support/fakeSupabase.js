// An in-memory stand-in for the parts of Supabase the auth code uses, so the
// server tests never need a real project or a network.
// Errors have the same shape and status as supabase-js 2.x:
//   invalid/revoked token -> status 4xx, Supabase unreachable -> status 0.
// (node --test also runs this file as a "test"; it has none, so it just passes.)

const UNREACHABLE = { name: 'AuthRetryableFetchError', message: 'fetch failed', status: 0 };

// Shared by every fake, so ids and tokens never repeat within a test run.
// (session.js remembers recent refresh tokens for a few seconds, so a token
// reused by a later test could otherwise get an earlier test's result.)
let nextId = 1;

export function createFakeSupabase({ refreshDelayMs = 20 } = {}) {
  const accounts = new Map(); // email -> { user, password, confirmed }
  const sessions = []; // { accessToken, refreshToken, user, active }
  const tables = { clubs: [] };

  const fake = {
    // Set to true to act as if Supabase can't be reached.
    down: false,
    // Calls the tests check.
    refreshCalls: 0,
    signOutCalls: [],
    uploads: [], // { bucket, path, body, options } for every Storage upload

    addUser({ email, password = 'secret123', name = '', confirmed = true, ownsClub = false }) {
      const user = { id: `user-${nextId++}`, email, user_metadata: { name } };
      accounts.set(email, { user, password, confirmed });
      if (ownsClub) {
        tables.clubs.push({
          id: `club-${user.id}`,
          owner_id: user.id,
          name: `Club of ${email}`,
          draft_description: '',
          published_description: '',
          draft_images: [],
          published_images: [],
        });
      }
      return user;
    },

    // A logged-in session for `user`, as if they had just signed in.
    startSession(user) {
      const session = {
        accessToken: `access-${nextId++}`,
        refreshToken: `refresh-${nextId++}`,
        user,
        active: true,
      };
      sessions.push(session);
      return session;
    },

    // The access token stops working (as when it passes its expiry time).
    expireAccessToken(accessToken) {
      const session = sessions.find((s) => s.accessToken === accessToken);
      if (session) session.accessToken = `expired-${session.accessToken}`;
    },

    // What setSessionCookies() expects, built from one of our sessions.
    toSupabaseSession(session) {
      return {
        access_token: session.accessToken,
        refresh_token: session.refreshToken,
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: 'bearer',
        user: session.user,
      };
    },
  };

  const findActive = (field, token) =>
    sessions.find((s) => s.active && s[field] === token) ?? null;

  // The shared admin client: supabase.auth.getUser, admin.signOut, and from().
  fake.admin = {
    auth: {
      async getUser(accessToken) {
        if (fake.down) return { data: { user: null }, error: UNREACHABLE };
        const session = findActive('accessToken', accessToken);
        if (!session) {
          return { data: { user: null }, error: { status: 403, message: 'invalid JWT' } };
        }
        return { data: { user: session.user }, error: null };
      },
      admin: {
        async signOut(accessToken, scope) {
          fake.signOutCalls.push({ accessToken, scope });
          if (fake.down) return { data: null, error: UNREACHABLE };
          const session = findActive('accessToken', accessToken);
          if (!session) return { data: null, error: { status: 403, message: 'invalid JWT' } };
          session.active = false; // revokes the access and the refresh token
          return { data: null, error: null };
        },
      },
    },

    // Storage uploads are recorded so tests can check exactly what was stored.
    storage: {
      from(bucket) {
        return {
          async upload(path, body, options) {
            fake.uploads.push({ bucket, path, body: Buffer.from(body), options });
            return { data: { path }, error: null };
          },
          async remove() {
            return { data: [], error: null };
          },
        };
      },
    },

    // Just enough of the query builder for .from(t).select(..).eq(..).maybeSingle().
    from(table) {
      const filters = [];
      const query = {
        select: () => query,
        eq(column, value) {
          filters.push([column, value]);
          return query;
        },
        async maybeSingle() {
          const row = (tables[table] ?? []).find((r) =>
            filters.every(([column, value]) => r[column] === value),
          );
          return { data: row ?? null, error: null };
        },
      };
      return query;
    },
  };

  // createAuthClient(): a fresh client per call, like the real one.
  fake.createAuthClient = () => ({
    auth: {
      async signInWithPassword({ email, password }) {
        if (fake.down) return { data: { user: null, session: null }, error: UNREACHABLE };
        const account = accounts.get(email);
        if (!account || account.password !== password) {
          return {
            data: { user: null, session: null },
            error: { status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' },
          };
        }
        if (!account.confirmed) {
          return {
            data: { user: null, session: null },
            error: { status: 400, code: 'email_not_confirmed', message: 'Email not confirmed' },
          };
        }
        const session = fake.startSession(account.user);
        return { data: { user: account.user, session: fake.toSupabaseSession(session) }, error: null };
      },

      async refreshSession({ refresh_token: refreshToken }) {
        fake.refreshCalls += 1;
        // Real refreshes take a moment; parallel requests arrive during it.
        await new Promise((resolve) => setTimeout(resolve, refreshDelayMs));
        if (fake.down) return { data: { user: null, session: null }, error: UNREACHABLE };
        const old = findActive('refreshToken', refreshToken);
        if (!old) {
          return {
            data: { user: null, session: null },
            error: { status: 400, code: 'refresh_token_not_found', message: 'Invalid Refresh Token' },
          };
        }
        // Rotation: the old session ends and a new one replaces it.
        old.active = false;
        const session = fake.startSession(old.user);
        const supabaseSession = fake.toSupabaseSession(session);
        return { data: { user: session.user, session: supabaseSession }, error: null };
      },

      async setSession({ access_token: accessToken, refresh_token: refreshToken }) {
        if (fake.down) return { data: { user: null, session: null }, error: UNREACHABLE };
        const session = findActive('accessToken', accessToken);
        if (!session || session.refreshToken !== refreshToken) {
          return {
            data: { user: null, session: null },
            error: { status: 403, message: 'invalid session' },
          };
        }
        return {
          data: { user: session.user, session: fake.toSupabaseSession(session) },
          error: null,
        };
      },
    },
  });

  return fake;
}
