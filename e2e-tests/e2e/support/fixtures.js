import { test as base, expect } from '@playwright/test';
import { CLIENT_URL } from './env.js';
import { Seeder, logIn } from './seed.js';

export const test = base.extend({
  // `seed` creates test data and cleans it up after the test, even if it fails.
  seed: async ({}, use) => {
    const seeder = new Seeder();
    await use(seeder);
    await seeder.cleanup();
  },

  // `loginAs(account)` logs this page in through the real login API, then
  // loads the app, exactly as if the user had logged in. The page's request
  // context shares the browser's cookies, so the httpOnly session cookies the
  // server sets land in the browser. Tests of the login pages use the forms instead.
  loginAs: async ({ page }, use) => {
    await use(async (account) => {
      await logIn(page.context().request, account);
      await page.goto(CLIENT_URL + '/clubs');
    });
  },

  // A second, logged-out browser: how a student or visitor sees the same page.
  visitorPage: async ({ browser }, use) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await use(page);
    await context.close();
  },
});

export { expect };

// For API-level checks, e.g. "another club gets 403": logs a request context in.
export { logIn };
