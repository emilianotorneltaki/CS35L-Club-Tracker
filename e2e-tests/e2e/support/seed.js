import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { API_URL, TEST_EMAIL_PREFIX, loadTestEnv } from './env.js';

// Creates test data directly in the TEST Supabase project
// Accounts are created already verified.

export const PASSWORD = 'e2e-Password-123';

let adminClient;
export function admin() {
  if (!adminClient) {
    const env = loadTestEnv();
    adminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return adminClient;
}

// A short random tag, e.g. "e2e-3f9a1c2b", so parallel tests never collide.
export function uniqueTag() {
  return `${TEST_EMAIL_PREFIX}${randomUUID().slice(0, 8)}`;
}

function must({ data, error }, what) {
  if (error) throw new Error(`Seeding failed (${what}): ${error.message}`);
  return data;
}

// One Seeder per test (see fixtures.js). It remembers what it created and
// deletes it when the test ends, pass or fail.
export class Seeder {
  constructor() {
    this.userIds = [];
    this.issuedEmails = [];
  }

  // A fresh, unused email for tests that sign up through the UI. Accounts made
  // with it are deleted at the end of the test too.
  email(label = 'user') {
    const email = `${uniqueTag()}-${label}@ucla.edu`;
    this.issuedEmails.push(email);
    return email;
  }

  async createUser({ email, metadata }) {
    const data = must(
      await admin().auth.admin.createUser({
        email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: metadata,
      }),
      `create user ${email}`,
    );
    this.userIds.push(data.user.id);
    return data.user;
  }

  async createStudent({ name = 'Test Student' } = {}) {
    const email = this.email('student');
    const user = await this.createUser({ email, metadata: { name, role: 'student' } });
    return { role: 'student', id: user.id, email, password: PASSWORD, name };
  }

  // A club account plus its public page. Options match what the app lets a
  // club set: description, application settings, links, events, positions.
  async createClub({
    name,
    description = '',
    application = null,
    links = [],
    events = [],
    positions = [],
    categories = [],
  } = {}) {
    const tag = uniqueTag();
    const email = `${tag}-club@ucla.edu`;
    const clubName = name ?? `${tag} Club`;
    const user = await this.createUser({ email, metadata: { role: 'club' } });

    const club = must(
      await admin()
        .from('clubs')
        .insert({
          owner_id: user.id,
          name: clubName,
          published_description: description,
          draft_description: description,
          ...(application && {
            application_status: application.status,
            application_url: application.url ?? null,
            status_reason: application.reason ?? null,
          }),
        })
        .select('id')
        .single(),
      `create club ${clubName}`,
    );

    if (links.length) {
      must(
        await admin().from('club_links').insert(links.map((l) => ({ club_id: club.id, ...l }))),
        'add links',
      );
    }
    if (events.length) {
      must(
        await admin()
          .from('club_events')
          .insert(
            events.map((e) => ({
              club_id: club.id,
              name: e.name,
              event_date: e.date,
              description: e.description ?? '',
            })),
          ),
        'add events',
      );
    }
    if (positions.length) {
      must(
        await admin()
          .from('club_positions')
          .insert(positions.map((p) => ({ club_id: club.id, requirements: '', ...p }))),
        'add positions',
      );
    }

    if (categories.length) {
      const ids = await categoryIds(categories);
      must(
        await admin()
          .from('club_categories')
          .insert(ids.map((category_id) => ({ club_id: club.id, category_id }))),
        'add categories',
      );
    }

    return { role: 'club', id: club.id, ownerId: user.id, email, password: PASSWORD, name: clubName };
  }

  // Deleting the auth user cascades to its club, links, events, positions and saves.
  async cleanup() {
    // Accounts the test created through the signup pages.
    if (this.issuedEmails.length) {
      const known = new Set(this.userIds);
      const { data } = await admin().auth.admin.listUsers({ page: 1, perPage: 1000 });
      for (const user of data?.users ?? []) {
        if (this.issuedEmails.includes(user.email) && !known.has(user.id)) {
          this.userIds.push(user.id);
        }
      }
    }
    for (const id of this.userIds) {
      const { error } = await admin().auth.admin.deleteUser(id);
      if (error && !/not found/i.test(error.message)) {
        console.warn(`Could not delete test user ${id}: ${error.message}`);
      }
    }
    this.userIds = [];
  }
}

// Category names (as seeded by schema.sql) -> ids, e.g. ['Academic', 'Social'].
export async function categoryIds(names) {
  const rows = must(await admin().from('categories').select('id, name'), 'list categories');
  return names.map((name) => {
    const row = rows.find((c) => c.name === name);
    if (!row) throw new Error(`Unknown category "${name}". Re-run supabase/schema.sql in the test project.`);
    return row.id;
  });
}

// Logs `context` (a Playwright APIRequestContext) in through the real API.
// The server answers with httpOnly session cookies, which the context keeps and
// sends from then on. Pass page.context().request to log a browser page in:
// it shares its cookies with the page.
export async function logIn(context, account) {
  const res = await context.post(`${API_URL}/auth/${account.role}/login`, {
    data: { email: account.email, password: account.password },
  });
  if (!res.ok()) {
    throw new Error(`Login failed for ${account.email}: ${res.status()} ${await res.text()}`);
  }
  return (await res.json()).user;
}

// Deletes every account whose email starts with the test prefix, including
// ones made through the signup pages and leftovers from crashed runs.
export async function deleteAllTestUsers() {
  let page = 1;
  const ids = [];
  for (;;) {
    const data = must(
      await admin().auth.admin.listUsers({ page, perPage: 1000 }),
      'list users',
    );
    ids.push(
      ...data.users.filter((u) => u.email?.startsWith(TEST_EMAIL_PREFIX)).map((u) => u.id),
    );
    if (data.users.length < 1000) break;
    page += 1;
  }
  for (const id of ids) await admin().auth.admin.deleteUser(id);
  return ids.length;
}
