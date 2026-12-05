import { createClient } from '@supabase/supabase-js';

// let instead of const so tests can swap in a stub
// Importers always get the current client
export let supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY,
);

// Fresh client per sign-up/sign-in so a user's session is never stored on the
// shared admin client above (which would downgrade its privileges).
export function createRealAuthClient() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

let authClientFactory = createRealAuthClient;

export function createAuthClient() {
  return authClientFactory();
}

// Tests: replace the supabase clients with stubs, not affecting real project
export function setSupabaseForTests({ admin, authClient } = {}) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('setSupabaseForTests cannot be used in production');
  }
  if (admin) supabase = admin;
  if (authClient) authClientFactory = authClient;
}