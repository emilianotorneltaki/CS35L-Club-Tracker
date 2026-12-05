# CS35L Club Tracker

Club Tracker is a web app for finding and joining clubs at UCLA. Students can
search for clubs, look at each club's page, save the ones they're interested in,
and find out how to apply. Clubs get their own account so they can keep their
page up to date: their logo, links, whether they're taking applications, a
timeline of upcoming events, and any open positions.

We built it for CS35L in Fall 2026.

## What it does

**For students**
- Sign up with a UCLA email and verify it before logging in (MH1, MH2)
- Search clubs by name or description (MH3)
- Open a club's page to see its description, logo, and links (MH4, SH4)
- See whether a club is accepting applications and follow its application link (MH5)
- Save clubs and come back to them later from the Saved page (SH3)

**For clubs**
- Create a club account and log in separately from student accounts (MH6, MH7)
- Set the application link, whether applications are open, and a short reason if they're closed (MH9)
- Add website and social media links (SH7)
- Upload a logo, which gets cropped to a square (SH6)
- Add events to the club's timeline, which shows them in date order (SH8)
- Post open positions and edit them later (SH9)

Still in progress at the time of writing: club descriptions with a draft and
published version (MH8), letting students see a club's timeline and positions
(SH1), and deadline notifications (SH5). Each of these has an open pull request.

## Tech stack

- **Frontend:** React 19, Vite, and React Router, in `client/`
- **Backend:** Express 5 in `server/`, using ES modules
- **Database and auth:** Supabase (Postgres, Auth, and Storage for logos)

The browser never talks to Supabase directly. Everything goes through the
Express server, which uses the Supabase secret key. Row level security is turned
on for every table, so the database can't be reached any other way.

## Getting started

### What you need

- Node.js (the current LTS) and npm
- Git
- Access to our Supabase project, or your own Supabase project if you want a
  separate copy

### 1. Install

Clone the repo, move into it, and install the dependencies for the root, the
client, and the server in one step:

```
npm run install:all
```

### 2. Set up environment variables

Copy the example file:

```
cp server/.env.example server/.env
```

Then fill in `server/.env`:

| Variable | What it is | Where to find it |
| --- | --- | --- |
| `SUPABASE_URL` | The project's URL | Supabase dashboard, Project Settings, API |
| `SUPABASE_SERVICE_KEY` | The secret (service role) key | Supabase dashboard, Project Settings, API Keys |
| `CLIENT_URL` | Where the React app runs. Used for the email verification link, and it is the only site allowed to call the API with the login cookies (CORS) | Leave it as `http://localhost:5173` when running locally |
| `NODE_ENV` | Set to `production` when deployed over HTTPS, so the login cookies get the `Secure` flag | Leave it unset locally (browsers drop `Secure` cookies on `http://localhost`) |
| `PORT` | The port the server listens on | Leave it as `4000`. The client expects the API there. |

Don't commit `server/.env`. The secret key gives full access to the database.

### 3. Set up the database

Skip this if you're using the shared project, since it's already set up.

For a new Supabase project, open the SQL Editor in the dashboard, paste in all
of `supabase/schema.sql`, and run it. This creates the tables and the
`club-logos` storage bucket. It's safe to run more than once, because
everything in it only gets created if it doesn't exist yet.

Then, under Authentication in the dashboard:

- In Sign In / Providers, under Email, keep "Confirm email" turned on.
- In URL Configuration, set the Site URL to `http://localhost:5173` and add
  `http://localhost:5173/auth/callback` to the Redirect URLs.

### 4. Run it

```
npm run dev
```

This starts both halves at once:

- The app at http://localhost:5173
- The API at http://localhost:4000. Vite forwards any request to `/api` here.

To check that the server can reach the database, open
http://localhost:4000/api/health/db. It should say `{"status":"ok"}`.

## Running the tests

The client and server each have their own tests, which use Node's built-in test
runner:

```
npm --prefix server test
npm --prefix client test
```

## How the code is organized

```
client/
  src/
    api.js          small wrapper around fetch; the login session goes along as cookies
    auth/           login state (AuthProvider, useAuth) and the RequireAuth route guard
    pages/          one component per page
    components/     smaller pieces used by the pages
    lib/            plain logic with no React, kept separate so it's easy to test
  test/

server/
  src/
    index.js        starts the server (loads .env, then listens)
    app.js          sets up Express: CORS, security headers, cookies, and the routes
    routes/         which URL goes to which handler
    controllers/    the handlers for auth, events, and positions
    middleware/     requireAuth (checks the login session), security headers, uploads
    services/       the shared Supabase client and the login session cookies (session.js)
    utils/          validation for links and application settings, image re-encoding
  test/

supabase/
  schema.sql        the database schema, which is the source of truth for every table
```

## API

All routes start with `/api`. Routes marked "logged in" need the login session
cookies, which the browser sends by itself (see [Login sessions](#login-sessions-and-security)).
Routes marked "club owner" also check that the logged-in account owns that club.

| Method | Route | Who can use it | What it does |
| --- | --- | --- | --- |
| POST | `/auth/student/signup` | Anyone | Create a student account |
| POST | `/auth/student/login` | Anyone | Log in as a student |
| POST | `/auth/club/login` | Anyone | Log in as a club |
| GET | `/auth/me` | Logged in | Get the current user, plus `clubId` for club accounts |
| POST | `/auth/session` | Anyone | Turn the tokens from an email verification link into login cookies |
| POST | `/auth/logout` | Anyone | Log out: end the session at Supabase and clear the login cookies |
| POST | `/clubs/signup` | Anyone | Create a club account |
| GET | `/clubs?q=keyword` | Anyone | Search clubs, or list all of them if there's no keyword |
| GET | `/clubs/:id` | Anyone | Get a club's page, including its links |
| GET | `/clubs/saved` | Logged in student | Get the student's saved clubs |
| POST | `/clubs/:id/save` | Logged in student | Save a club |
| DELETE | `/clubs/:id/save` | Logged in student | Unsave a club |
| POST | `/clubs/:id/links` | Club owner | Add a link |
| POST | `/clubs/:id/logo` | Club owner | Upload a logo (PNG or JPEG, up to 2 MB) |
| PUT | `/clubs/:id/application` | Club owner | Update the application settings |
| GET | `/clubs/:id/events` | Anyone | Get the club's timeline events |
| POST | `/clubs/:id/events` | Club owner | Add a timeline event |
| GET | `/clubs/:id/positions` | Anyone | Get the club's open positions |
| POST | `/clubs/:id/positions` | Club owner | Add a position |
| PUT | `/clubs/:id/positions/:positionId` | Club owner | Edit a position |

When the input is invalid, the server responds with a 400 and a message
explaining what's wrong. Event and position errors also include a `fields`
object, so the form can show each message next to the matching input.

## Login sessions and security

The login session is kept where page scripts can't read it, so a bug that lets
someone run a script on our site (XSS), or a bad npm package, can't steal it.

- **httpOnly cookies.** Logging in (and opening an email verification link) makes
  the server set two cookies: `ct_access` (the Supabase access token, about an hour)
  and `ct_refresh` (the refresh token, kept for 7 days). Both are `HttpOnly`,
  `SameSite=Lax` and `Path=/`, plus `Secure` when `NODE_ENV=production`. No token is
  ever in a response body, `localStorage`, or `document.cookie`, and the client never
  sends an `Authorization` header. The client learns who is logged in from `GET /api/auth/me`.
- **Refreshing.** When the access token has expired, `services/session.js` uses the
  refresh cookie to get a new session and sets new cookies on the same response, so
  the user stays logged in. Requests that arrive together share one refresh. The
  cookies are cleared only when Supabase rejects the refresh token, not when Supabase
  can't be reached.
- **Email verification.** Supabase puts the new session in the link's URL hash, which
  never reaches the server. The `/auth/callback` page removes it from the address bar
  and posts it once to `POST /api/auth/session`, which checks it and sets the cookies.
- **Logging out** (`POST /api/auth/logout`) ends the session at Supabase and clears both
  cookies, even if the session has already expired.
- **CORS** allows only `CLIENT_URL`, with credentials. The description editor and club
  signup call the API on port 4000 directly; that still gets the cookies because
  `localhost:5173` and `localhost:4000` are the same site. When deployed, the client
  and the API must be on the same site too (for example the same domain), or the
  browser won't send `SameSite=Lax` cookies to the API.
- **Security headers.** Every API response has `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` and a
  `default-src 'none'; frame-ancestors 'none'` Content-Security-Policy, and no `X-Powered-By`.
- **Content-Security-Policy for the app.** `npm run build` adds a CSP `<meta>` tag to
  `index.html` that only allows our own files, Google Fonts, images from Supabase
  Storage, and calls to our API (`npm run dev` doesn't get one, since Vite's dev server
  needs inline scripts). For a deployed build, set `VITE_SUPABASE_URL` (your project URL)
  and `VITE_API_URL` when building; without them it allows any `*.supabase.co` project
  and `http://localhost:4000`. A `<meta>` CSP can't stop other sites from framing the
  app, so the host serving the built files should also send
  `Content-Security-Policy: frame-ancestors 'none'`.
- **Links.** Only `http://` and `https://` links are saved (server validation, plus database
  checks on `club_links.url` and `clubs.application_url`) and shown as links (`client/src/lib/safeUrl.js`).
- **Uploaded images** (logos and description images) are re-encoded with `sharp`, so only
  their pixels are stored: no hidden scripts and no EXIF metadata such as GPS location.
- **No GET route changes data**, so `SameSite=Lax` cookies can't be used by another site
  to make changes through links or images.

## How we worked

Each user story got its own branch, named after the story (for example
`MH7-club-login` or `SH6-club-logo`). When a story was done, we opened a pull
request into `main`, and someone else on the team reviewed it before it was
merged. Any change to the database went into `supabase/schema.sql` in the same
pull request, and was also applied to the shared Supabase project so everyone
stayed in sync.

## UML diagrams

Component diagram: The app has three tiers, which include a React single-page app in the browser, an Express server, and Supabase (Auth, Postgres, and Storage). The browser never talks with Supabase directly, as every request goes through the Express server, which holds the only Supabase key.

```mermaid
flowchart TB
  subgraph C["Browser: React SPA (:5173)"]
    UI["Pages + components"]
    CA["Client auth<br/>AuthProvider, RequireAuth"]
    API["API access<br/>fetch wrappers"]
  end
  P["Vite dev proxy<br/>/api to :4000"]
  subgraph S["Express server (:4000)"]
    R["Routers + controllers"]
    AC["Access checks"]
    SV["services/supabase.js<br/>admin client"]
  end
  subgraph B["Supabase"]
    AU["Auth"]
    DB["Postgres"]
    ST["Storage"]
  end
  UI --> CA
  UI --> API
  API -- "REST /api" --> P --> R
  API -. "REST, direct to :4000" .-> R
  R --> AC
  R --> SV
  AC --> SV
  SV --> AU
  SV --> DB
  SV --> ST
  AU -. "verification email link" .-> UI
```

When a club adds an event, the form checks the input in the browser first. Then it sends the
event to the server with the club's login cookies. The server checks that the session is valid
(`requireAuth`), that this account owns the club (`requireClubOwner`), and validates the input
again before saving it to Supabase. The new event comes back and is sorted into the timeline
by date.


```mermaid
sequenceDiagram
    actor Club as Club recruiter
    participant UI as ClubTimeline (React)
    participant API as Express server
    participant DB as Supabase

    Club->>UI: Fill name, date, description, click "Add event"
    UI->>UI: validateEvent() (client-side)
    alt invalid input
        UI-->>Club: Show error under the bad field
    else valid
        UI->>API: POST /api/clubs/:id/events (session cookies)
        API->>DB: requireAuth: verify session (refresh if expired)
        API->>DB: requireClubOwner: is this the club's owner?
        alt not the owner
            API-->>UI: 403 Forbidden
        else owner
            API->>API: validateEvent() (server-side)
            API->>DB: insert into club_events
            DB-->>API: new event row
            API-->>UI: 201 Created + event
            UI->>UI: sortEvents() by date
            UI-->>Club: Event appears in date order on the timeline
        end
    end
```

## Team

- Emiliano Tornel Taki
- Kay Kim
- Nidhi Vallabhaneni
- Jayden
- Pranav Bhramasandra
