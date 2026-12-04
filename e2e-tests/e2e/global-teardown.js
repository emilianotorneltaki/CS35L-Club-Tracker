import { deleteAllTestUsers } from './support/seed.js';

// After the run: make sure no test account is left behind, even if a test
// was killed before its own cleanup ran.
export default async function globalTeardown() {
  await deleteAllTestUsers();
}
