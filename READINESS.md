# Readiness report

CampusLab (Lab Booking) — Exercise 4. Deployed is not the same as ready: this file says
what works, what does not, and how each claim was checked. Items marked **PENDING** still
need an action on an outside dashboard (Render, Neon, Google Cloud) and are not claimed as done.

## 1. Live URL

- URL: https://campuslab-c3lf.onrender.com (also `liveUrl` in `course.json`).
  The free instance sleeps when idle; the first request can take about 50 seconds.
- Host: Render, Docker web service built from the repository `Dockerfile`, Frankfurt
  region, auto-deploy set to "After CI checks pass".
- Deploy pipeline checked on 2026-12-12: commit `83900c4` was pushed, CI passed, and Render
  deployed it with the trigger "Auto-Deploy" (31.9 s). How I checked: Render → Deploys list.
- Databases: production uses the Neon `production` branch; CI uses the separate Neon `test`
  branch (`TEST_DATABASE_URL` secret), because the tests truncate every table. How I checked:
  the `ep-…` host in Render's `DATABASE_URL` matches the production branch, and the GitHub
  secret was set from the test branch; CI passed against it.
- Database: Neon Postgres (`DATABASE_URL`), SSL on.
- How to verify: `curl -i <URL>/health` must return `200 {"status":"ok","db":"ok"}`;
  `node checks/ex4.mjs` checks the same endpoint and the page title.
- How I checked: on 2026-12-12, `GET https://campuslab-c3lf.onrender.com/health` returned
  `{"status":"ok","db":"ok"}`, so the container is running and reaches Neon. The handler in
  `app.js` runs `SELECT 1` against the pool and returns 200 or 503. `/` redirects to `/login`
  (or `/workstations` when signed in).

## 2. Environment variables

| Variable | Required | Used in | What happens when it is missing |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes (production) | `data/db.js` | the process throws `missing DATABASE_URL` at start-up and does not listen |
| `TEST_DATABASE_URL` | yes (tests/CI only) | `data/db.js` when `NODE_ENV=test` | tests throw `missing TEST_DATABASE_URL` |
| `SESSION_SECRET` | yes | `app.js` | the process throws `missing SESSION_SECRET` at start-up |
| `PORT` | no | `index.js` | defaults to 3000; Render sets it |
| `GOOGLE_CLIENT_ID` | for Google sign-in | `routes/authRoutes.js`, `services/authService.js` | Google sign-in is disabled; email/password still works |
| `GOOGLE_CLIENT_SECRET` | for Google sign-in | `routes/authRoutes.js` | same as above |
| `GOOGLE_REDIRECT_URI` | for Google sign-in | `routes/authRoutes.js` | same as above; in production it is `<live URL>/auth/google/callback` |
| `GEMINI_API_KEY` | no | `routes/suggestionRoutes.js` → `lib/geminiClient.js` | no model client is created; booking suggestions use the keyword fallback and say so on screen |
| `GEMINI_MODEL` | no | same | defaults to `gemini-3.7-flash` |
| `MCP_USER_EMAIL`, `MCP_USER_PASSWORD` | only for the MCP server, not on Render | `mcp-server/server.js` | the booking tools answer with an error; the lecture tools still work |

- All of them are in `.env.example` with placeholder values; `.env` is in `.gitignore` and
  `.dockerignore`.
- How I checked: read every `process.env.*` reference in the code
  (`grep -rn "process.env" app.js index.js routes services data`) and compared with
  `.env.example`. The start-up refusal is the explicit `throw` in `app.js` and `data/db.js`;
  run `env -u SESSION_SECRET npm start` locally to see it fail.
- Secrets search: `git grep` for Google API keys (`AIza…`), OAuth secrets (`GOCSPX-…`),
  Postgres URLs with passwords and `sk-…` keys over the working tree **and** inside
  `campuslab-repo.zip` / `campuslab-changes.zip` (two old archives, removed from the repository on 2026-12-14) found nothing. Limitation: the history
  check was done on a shallow clone; run `git log -p | grep -E "AIza|GOCSPX-|neon.tech"`
  on a full clone before the defence.

## 3. What happens when things fail

| Failure | Expected behaviour | How I checked |
| --- | --- | --- |
| Database down | `/health` returns 503 `{"status":"error","db":"down"}`; pages that need data show "Unable to load…" | **first live test failed** (2026-12-13): restarting the Neon production compute made Render answer **502 Bad Gateway**, because the Node process crashed: the `pg` pool had no `'error'` listener, so a dropped idle connection killed the app. Render restarted it and `/health` returned `ok` again within about a minute. Fixed by adding `pool.on('error', …)` in `data/db.js`, with a regression test. Re-tested after the fix was live (`50d4714`): restarting the compute again did **not** crash the app (no 502), and `/health` answered `ok` on every reload. The 503 response itself could not be captured live: the Neon free plan has no "Suspend compute" option, only "Restart compute", and the restart finished faster than the page could be reloaded. The 503 branch is covered by the `/health` handler in `app.js`. Screenshots: `docs/screenshots/live-502-before-fix.png`, `docs/screenshots/neon-no-suspend-option.png` |
| Unknown route | 404 `Not Found`, no stack trace | 404 handler at the end of `app.js` |
| Malformed JSON body | 400 `Bad Request` | `SyntaxError` branch of the error handler in `app.js`; `curl -X POST -H 'Content-Type: application/json' -d '{bad' <URL>/bookings` |
| Unhandled error | 500 `Internal Server Error`; the message is logged on the server, the stack is never sent | error handler in `app.js` logs `error.message` only |
| Invalid booking times / overlap / other user's booking | 400 / 409 / 403 | automated tests AC-19, AC-20, AC-24 |
| Bad deploy | roll back with Render → Deploys → "Rollback" to the previous deploy | done on 2026-12-12: rolled back twice (to `0e1c777`, then to `5c3947f`); the rollbacks took 13 s and 10.8 s. Render switches auto-deploy off after a rollback, so it had to be switched back on |
| Redeploy | records survive because data is in Neon, not in the container | done on 2026-12-12: created a booking on the live site, ran Manual Deploy → Deploy latest commit, and the booking was still listed afterwards |

## 4. The four states of one screen

Screen: the dashboard (`/workstations`), "My bookings" and "All bookings" panels.
Screenshots were taken from the real page code in headless Chromium with the API
answers stubbed:

| State | What the user sees | Evidence |
| --- | --- | --- |
| Loading | "Loading your bookings…" / "Loading all bookings…" (`role="status"`) | `docs/screenshots/dashboard-loading-1280.png` |
| Content | booking cards with "Cancel booking"; table rows with owner email | `docs/screenshots/dashboard-content-1280.png` |
| Empty | "You have no bookings yet. Choose a workstation to get started." | `docs/screenshots/dashboard-empty-1280.png` |
| Error | "Unable to load your bookings. Please try again." (no JSON, no stack) | `docs/screenshots/dashboard-error-1280.png` |

How I checked: rendered `routes/workstationRoutes.js` with stubbed data, answered
`/bookings` with never / `[]` / one booking / HTTP 500, and screenshotted each.

## 5. The request waterfall

Dashboard load, in order:

1. `GET /workstations` — server-rendered HTML; labs and workstations are already in it
   (one database query in `workstationService.listLabsAndWorkstations`).
2. In parallel after the page parses: `GET /bookings` (my bookings) and `GET /bookings/all`.
3. No further requests until the user acts (`POST /bookings`, `DELETE /bookings/:id`).

There is no chain of three or more dependent requests. How I checked: read the page's
script (`loadBookings()` and `loadAllBookings()` both start on load and do not wait for
each other), then on 2026-12-13 reloaded the live dashboard with the DevTools Network tab
open: `workstations` (document, 62 ms), then `bookings` (fetch, 52 ms) and `all` (fetch,
70 ms) side by side; the whole load finished in about 130 ms with the service awake.
Screenshot: `docs/screenshots/live-network-waterfall.png`.

## 6. Security basics

| Check | Status | How I checked |
| --- | --- | --- |
| Passwords hashed with bcrypt | done | `services/authService.js`; test AC-10 |
| Protected pages need a session | done | `/workstations` redirects to `/login`; test AC-12 |
| Booking API needs a session | done | 401 without one; tests AC-21, AC-26 |
| Suggestions API needs a session and limits input | done | `POST /suggestions` returns 401 without a session and 400 for empty or over-300-character text; tests AC-35 |
| Staff-only actions are checked in the service | done | `staffService` reads the role from the database (not the session) and checks `lab_staff` before adding a workstation; students get 403, visitors 401; tests AC-37 |
| One user cannot cancel another's booking | done | 403; test AC-24 |
| Database connection is encrypted and the certificate is checked | done | `ssl: { rejectUnauthorized: true }` in `data/db.js` (it was `false` until 2026-12-13, which would have accepted a fake server); CI connects to Neon with it |
| SQL parameterised | done | data layer uses `?` → `$n` placeholders only |
| Output escaped | done | `escapeHtml` in `workstationRoutes.js`; client uses `textContent` |
| No stack traces to users | done | error handler in `app.js` |
| Secrets not in Git | done | see section 2 |
| Google OAuth on the live site | done | on 2026-12-12 the Render callback URL was registered in Google Cloud and "Continue with Google" signed in on https://campuslab-c3lf.onrender.com, both with the owner's account and with an account that is not on the test-user list |
| Session cookie `secure` | **gap** | `cookie: { secure: false }` in `app.js`, see section 7 |
| Rate limiting on `/login` | **gap** | none, see section 7 |
| Access control between two real accounts on the live site | done | on 2026-12-13, account A (sankolait203) booked Workstation 1 (booking id 3, read with `fetch('/bookings')` in the DevTools console). Signed in as a different account in a private window, `fetch('/bookings/3', {method:'DELETE'})` did not remove it: the booking was still listed for account A afterwards. `DELETE /bookings/7` (no such booking) returned 404 Not Found |

## 7. Known gaps, ranked by risk

1. **Session cookie is not `secure`, and there is no `trust proxy`** (high). On Render the
   cookie could also travel over plain HTTP. Fix: `app.set('trust proxy', 1)` and
   `cookie: { secure: process.env.NODE_ENV === 'production', httpOnly: true, sameSite: 'lax' }`.
   How I checked: read `app.js`.
2. **Sessions are kept in memory** (high for reliability). The default `MemoryStore` loses
   every session on each redeploy or restart and leaks memory. Fix: `connect-pg-simple`
   with the Neon database. How I checked: no `store` option in `app.js`.
3. **No rate limiting on `/login` and `/register`** (medium). Passwords can be guessed
   without limit. Fix: `express-rate-limit` on those two routes.
4. **"All bookings" shows every user's email to every signed-in user** (medium, privacy).
   AC-29 asks for it, but it should be staff-only. How I checked: `GET /bookings/all`
   in `routes/bookingRoutes.js` only checks that someone is signed in.
5. **Unexpected errors can echo internal messages** (medium). In `routes/bookingRoutes.js`
   the POST and DELETE handlers return `error.message` for every error, including the
   500 default, so a raw database message could reach the browser. Fix: send a fixed
   "Internal Server Error" for anything without a known `error.code`, and log the rest.
   How I checked: read `getStatusCode` and the `catch` blocks.
6. **Demo accounts with a known password exist on the live site** (medium). For the
   defence demo, `student@example.com` and `staff@example.com` are seeded with the
   password `password123`, so anyone who reads the repository can sign in to the live
   site as staff and add laboratories. Fix for a real deployment: seed only in
   development, or read the demo password from an environment variable. How I checked:
   `data/db.js` seeds both accounts on every start.
7. **The keyword fallback understands only simple phrasings** (low). When Gemini is slow or
   down, "next Thursday after 4" is read as "Thursday", whole day. How I checked: AC-33
   tests list exactly what it understands; a live message ("next 2 days … at night and in
   the noon") was first misread and is now a test.

## 8. The model feature in production

- What it does: "Find a time with the assistant" on the dashboard. A student writes when
  they are free ("I'm free this weekend afternoon"); Gemini turns the words into time
  windows; the app checks the real bookings and offers up to six free workstation slots,
  each bookable with one click. The model never decides availability, so it cannot
  invent a free workstation. Code: `lib/geminiClient.js` (the only file naming the
  provider), `services/suggestionService.js`, `routes/suggestionRoutes.js`.
- What data leaves the app: only the student's message (at most 300 characters),
  today's date and weekday, the time zone and the opening hours are sent to Google.
  No email address, user id, name or booking data is sent. How I checked: test AC-36
  asserts the exact object passed to the client and that the request body contains no
  `@`; the prompt is built only from those fields (`buildPrompt`).
- Logging: the student's message is never logged. On a failure the log line is the
  error status or "invalid JSON", never the model's echo of the text. How I checked: AC-33
  tests feed a message with a name and assert it is not in the log.
- When the provider is down: the call has a 12-second timeout (`AbortSignal.timeout`) and uses `thinkingLevel: LOW`, because on 2026-12-13 the first live calls with the default level hit an 8-second timeout (Render log: "The operation was aborted due to timeout");
  any error status (such as 429 rate-limited), timeout, invalid JSON or unusable answer
  switches to a deterministic keyword fallback. The screen then says "The AI assistant is
  not available right now, so these times come from a simple keyword match", and booking
  keeps working. With no API key the fallback is used every time. How I checked: AC-33
  tests with a fake client (429, timeout, broken JSON, empty answer, no key), and the
  stubbed-browser screenshots `suggest-fallback.png` and `suggest-failed.png`.
- Checking the output: windows with impossible or past dates, dates over 14 days ahead,
  or invalid times are dropped; times are clamped to 08:00–22:00; at most 7 windows; the
  booking length must be 1–4 hours. How I checked: AC-34 tests.
- Cost of one call: model `gemini-3.7-flash`. On 2026-12-13 Google's Gemini pricing page
  listed it at $0.75 per 1M input tokens and $3.75 per 1M output tokens (introductory,
  through 2026-12-31; $1.50 / $7.50 from 2027-01-01). One suggestion request is about
  300 input tokens (the prompt) and about 60 output tokens (the JSON), so about
  300 × $0.75/1M + 60 × $3.75/1M ≈ $0.00045 per call, under a twentieth of a cent; at the
  2027 price about $0.0009. Thinking tokens, if the model uses them, are billed as output
  and could raise this. On the free tier it costs $0.
- Status in production: working. `GEMINI_API_KEY` is set in Render. The first live call
  timed out and the fallback answered, as designed; after switching to `thinkingLevel:
  LOW` and a 12-second timeout, on 2026-12-13 the message "i want to book a lab in the
  next 2 days im free at night and in the noon" was answered by Gemini within a few
  seconds with six free slots (12:00 and 13:00, 18:00 and 19:00 on 13 December, and 12:00
  and 13:00 on 14 December). How I checked: the live dashboard showed "Suggested by the AI
  assistant from your message". Screenshot: `docs/screenshots/live-suggestions-gemini.png`.
  Known limit: with four windows the six-slot cap left out the evening of 14 December. Tests never call the provider: under
  `NODE_ENV=test` the route creates no client.

## 9. The MCP server in production

- What it offers: the two Exercise 1 lecture tools and five booking tools:
  `list_workstations`, `check_availability`, `list_my_bookings`, `book_workstation`,
  `cancel_my_booking` (`mcp-server/bookingTools.js`). Each calls the same service function
  as its HTTP route (`createBooking`, `cancelBooking`, `listUserBookings`,
  `listAvailability`, `listLabsAndWorkstations`), so validation, overlap and ownership
  rules are identical. How I checked: AC-39 tests assert the tools call those functions
  with the signed-in student's ID, and `tests/mcpWiring.test.js` asserts they are the very
  same function objects the route modules use.
- Who may call it, and as whom: it runs over stdio on the developer's machine (`npm run
  --silent mcp`); it is not deployed and has no network port, so only someone who can
  start it on that machine can call it. It acts as exactly one ordinary student account,
  given in `MCP_USER_EMAIL` and `MCP_USER_PASSWORD`, signed in with the same
  `authService.authenticate` as the login page. It refuses to start the booking tools for
  a staff account, and has no staff tools, so it can never act as an admin. Without the
  two variables the booking tools answer with an error and the lecture tools still work.
  How I checked: AC-39 tests for missing credentials, wrong credentials and a staff
  account; `node mcp-server/check.mjs -- node mcp-server/server.js` passes 12/12.
- What it can reach: that student's own bookings and the public lab list, nothing more.
  Cancelling someone else's booking is refused by the service (`FORBIDDEN`), as over HTTP.
- stdout carries only protocol messages: the server sends anything printed with
  `console.log` (for example dotenv's start-up line) to stderr.
