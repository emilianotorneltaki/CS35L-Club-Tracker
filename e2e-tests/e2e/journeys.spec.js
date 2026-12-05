import { test, expect, logIn } from './support/fixtures.js';
import { API_URL } from './support/env.js';
import { uniqueTag } from './support/seed.js';

// End-to-end tests of the app's main user journeys: a real browser, the React
// client, the Express server and a TEST Supabase project. Each test creates its
// own accounts and clubs (see support/seed.js) and deletes them afterwards.

// 1. Student: log in, find a club, save it, see it on the Saved page.
//    Covers MH2 (student login), MH3 (search), MH4 (club page), SH3 (saved clubs).
test('a student finds a club and saves it', async ({ page, seed }) => {
  const tag = uniqueTag();
  const club = await seed.createClub({ name: `${tag} Robotics`, description: 'We build robots.' });
  const student = await seed.createStudent({ name: 'Joe Bruin' });

  await page.goto('/login');
  await page.getByLabel('UCLA email').fill(student.email);
  await page.getByLabel('Password').fill(student.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Joe Bruin' })).toBeVisible();

  await page.goto('/clubs');
  await page.getByRole('searchbox', { name: 'Search clubs' }).fill(`${tag} robotics`);
  await page.getByRole('heading', { name: club.name }).click();
  await expect(page.getByRole('heading', { level: 1, name: club.name })).toBeVisible();
  await expect(page.getByText('We build robots.')).toBeVisible();

  await page.getByRole('button', { name: '☆ Save club' }).click();
  await expect(page.getByRole('button', { name: '★ Saved' })).toBeVisible();

  await page.goto('/saved');
  await expect(page.getByRole('heading', { name: club.name })).toBeVisible();
});

// 2. Club recruiter opens applications, students can apply; closing disables it.
//    Covers MH7 (club login), MH9 (application settings), MH5 (Apply button).
test('a club opens and closes applications, and students see it', async ({ page, visitorPage, seed }) => {
  const club = await seed.createClub();
  const formUrl = 'https://forms.gle/e2e-application';

  await page.goto('/club/login');
  await page.getByLabel('Email').fill(club.email);
  await page.getByLabel('Password').fill(club.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('link', { name: 'View club page' }).click();

  const settings = page.locator('form.application-settings');
  await settings.getByLabel('Application link').fill(formUrl);
  await settings.getByLabel('Status').selectOption('accepting');
  await settings.getByRole('button', { name: 'Save' }).click();
  await expect(settings.getByText('Saved.')).toBeVisible();

  // A student (logged out) sees an Apply link that opens the form in a new tab.
  await visitorPage.goto(`/clubs/${club.id}`);
  const apply = visitorPage.getByRole('link', { name: 'Apply' });
  await expect(apply).toHaveAttribute('href', formUrl);
  await expect(apply).toHaveAttribute('target', '_blank');

  await settings.getByLabel('Status').selectOption('not_accepting');
  await settings.getByLabel(/Explanation shown to students/).fill('Deadline passed, see you in spring!');
  await settings.getByRole('button', { name: 'Save' }).click();
  await expect(settings.getByText('Saved.')).toBeVisible();

  await visitorPage.reload();
  await expect(visitorPage.getByRole('button', { name: 'Apply' })).toBeDisabled();
  await expect(visitorPage.getByText('Deadline passed, see you in spring!')).toBeVisible();
});

// 3. Club keeps its page up to date; students see the changes.
//    Covers SH7 (adding links), SH4 (opening links), SH8 (timeline), SH1 (students see it).
test('a club adds a link and an event, and students see them', async ({ page, visitorPage, seed, loginAs }) => {
  const club = await seed.createClub();
  await loginAs(club);
  await page.goto(`/clubs/${club.id}`);

  await page.getByRole('button', { name: '+ Add link' }).click();
  const linkForm = page.locator('form.add-link-form');
  await linkForm.getByLabel('Type').selectOption('website');
  await linkForm.getByLabel('Link', { exact: true }).fill('https://example.com');
  await linkForm.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: 'Website' })).toBeVisible();

  const eventForm = page.locator('form').filter({ hasText: 'Add an event' });
  await eventForm.getByLabel('Event name').fill('Info Session');
  await eventForm.getByLabel('Date').fill('2027-01-15');
  await eventForm.getByRole('button', { name: 'Add event' }).click();
  await expect(page.locator('.timeline-name')).toHaveText(['Info Session']);

  await visitorPage.goto(`/clubs/${club.id}`);
  const website = visitorPage.getByRole('link', { name: 'Website' });
  await expect(website).toHaveAttribute('href', 'https://example.com/');
  await expect(website).toHaveAttribute('target', '_blank');
  await expect(visitorPage.locator('.timeline-name')).toHaveText(['Info Session']);
});

// 4. The server refuses changes from anyone who doesn't own the club, even if
//    they skip the website and call the API directly.
test("nobody but the owner can change a club", async ({ request, playwright, seed }) => {
  const club = await seed.createClub();
  const otherClub = await seed.createClub();
  // A separate request context with its own cookie jar, logged in as the other club.
  // `request` stays logged out.
  const asOtherClub = await playwright.request.newContext();
  await logIn(asOtherClub, otherClub);

  const changes = [
    ['put', `/clubs/${club.id}/application`, { application_status: 'not_accepting' }],
    ['post', `/clubs/${club.id}/links`, { type: 'website', url: 'https://example.com/' }],
    ['post', `/clubs/${club.id}/events`, { name: 'Hack', date: '2027-01-01' }],
  ];
  try {
    for (const [method, path, data] of changes) {
      expect((await request[method](API_URL + path, { data })).status(), `${path} logged out`).toBe(401);
      expect((await asOtherClub[method](API_URL + path, { data })).status(), `${path} other club`).toBe(403);
    }
  } finally {
    await asOtherClub.dispose();
  }
});

// 5. XSS hardening: the login session lives in httpOnly cookies, so scripts on
//    the page can never read it, and it survives reloads and token refreshes.
test('the login session is never readable by page scripts', async ({ page, seed }) => {
  const student = await seed.createStudent({ name: 'Joe Bruin' });
  const welcome = page.getByRole('heading', { name: 'Welcome, Joe Bruin' });

  await page.goto('/login');
  await page.getByLabel('UCLA email').fill(student.email);
  await page.getByLabel('Password').fill(student.password);
  const loginResponse = page.waitForResponse((res) => res.url().endsWith('/api/auth/student/login'));
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(welcome).toBeVisible();

  // The browser holds the session as httpOnly cookies...
  const sessionCookies = (await page.context().cookies()).filter((c) => c.name.startsWith('ct_'));
  expect(sessionCookies.map((c) => c.name).sort()).toEqual(['ct_access', 'ct_refresh']);
  for (const cookie of sessionCookies) {
    expect(cookie.httpOnly, cookie.name).toBe(true);
    expect(cookie.sameSite, cookie.name).toBe('Lax');
  }

  // ...but no token appears anywhere a script could read it.
  const loginBody = await (await loginResponse).text();
  const pageCookies = await page.evaluate(() => document.cookie);
  const storage = await page.evaluate(() =>
    JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }),
  );
  expect(pageCookies).not.toMatch(/ct_access|ct_refresh/);
  expect(await page.evaluate(() => localStorage.getItem('clubTracker.accessToken'))).toBeNull();
  for (const cookie of sessionCookies) {
    expect(loginBody, 'login response body').not.toContain(cookie.value);
    expect(storage, 'localStorage / sessionStorage').not.toContain(cookie.value);
  }

  // Still logged in after a reload.
  await page.reload();
  await expect(welcome).toBeVisible();

  // Still logged in when the access cookie is gone: the server refreshes the
  // session from the refresh cookie and sets a new access cookie.
  await page.context().clearCookies({ name: 'ct_access' });
  await page.reload();
  await expect(welcome).toBeVisible();
  const afterRefresh = (await page.context().cookies()).map((c) => c.name);
  expect(afterRefresh).toContain('ct_access');

  // Logging out clears both cookies.
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  const afterLogout = (await page.context().cookies()).filter((c) => c.name.startsWith('ct_'));
  expect(afterLogout).toEqual([]);
});

// 6. The description editor calls the API cross-origin (port 4000) and still
//    gets the session cookies.
test('a club opens its description editor with the cookie session', async ({ page, seed, loginAs }) => {
  const club = await seed.createClub({ description: 'We play chess.' });
  await loginAs(club);

  await page.goto('/club/description');
  await expect(page.getByRole('heading', { level: 1, name: club.name })).toBeVisible();
});
