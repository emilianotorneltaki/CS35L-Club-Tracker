import { test as base, expect } from '@playwright/test';
import { CLIENT_URL } from './env.js';
import { Seeder, loginToken } from './seed.js';

// Must match TOKEN_KEY in client/src/auth/AuthProvider.jsx.
const TOKEN_KEY = 'clubTracker.accessToken';

export const test = base.extend({
  // `seed` creates test data and cleans it up after the test, even if it fails.
  seed: async ({}, use) => {
    const seeder = new Seeder();
    await use(seeder);
    await seeder.cleanup();
  },

  // `loginAs(account)` logs this page in through the real login API, then
  // loads the app with the session saved, exactly as if the user had logged in.
  // Tests of the login pages themselves use the forms instead.
  loginAs: async ({ page, request }, use) => {
    await use(async (account) => {
      const token = await loginToken(request, account);
      await page.goto(CLIENT_URL + '/clubs');
      await page.evaluate(([key, value]) => localStorage.setItem(key, value), [TOKEN_KEY, token]);
      return token;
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

// The token for API-level checks (e.g. "another club gets 403").
export { loginToken };
