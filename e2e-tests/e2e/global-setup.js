import { deleteAllTestUsers } from './support/seed.js';

// Before the run: remove leftovers from any earlier run that crashed.
export default async function globalSetup() {
  const removed = await deleteAllTestUsers();
  if (removed) console.log(`Removed ${removed} leftover test account(s) from an earlier run.`);
}
