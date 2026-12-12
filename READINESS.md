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
| `GEMINI_API_KEY` | no (feature not built) | listed in `.env.example` only | nothing: no code reads it yet (see section 8) |

- All of them are in `.env.example` with placeholder values; `.env` is in `.gitignore` and
  `.dockerignore`.
- How I checked: read every `process.env.*` reference in the code
  (`grep -rn "process.env" app.js index.js routes services data`) and compared with
  `.env.example`. The start-up refusal is the explicit `throw` in `app.js` and `data/db.js`;
  run `env -u SESSION_SECRET npm start` locally to see it fail.
- Secrets search: `git grep` for Google API keys (`AIza…`), OAuth secrets (`GOCSPX-…`),
  Postgres URLs with passwords and `sk-…` keys over the working tree **and** inside
  `campuslab-repo.zip` / `campuslab-changes.zip` found nothing. Limitation: the history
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
| One user cannot cancel another's booking | done | 403; test AC-24 |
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
6. **The UI has no type or spacing scale** (low). About 20 different `font-size` values
   are typed by hand. How I checked: `grep font-size routes/workstationRoutes.js | sort | uniq -c`.
7. **The model feature and the booking MCP tools are not built yet** (low for safety, high
   for grading). See sections 8 and 9.

## 8. The model feature in production

- Status: **not implemented.** `SPEC.md` describes a Gemini assistant, but no code calls a
  provider and nothing reads `GEMINI_API_KEY`.
- Data that leaves the app: none today. No user data is sent to a third party, and no
  tokens are used, so each request costs $0. When built, only the question and the
  public lab/workstation list should be sent, never emails or other bookings.
- When the provider is down: not applicable yet. The planned design is a timeout plus a
  deterministic fallback message, and the booking flow does not depend on it.
- How I checked: `grep -rni gemini routes services data app.js` finds nothing.

## 9. The MCP server in production

- Status: the server in `mcp-server/` is still the Exercise 1 lectures server
  (`find_lecture`, `list_lectures`). The booking tools in the `SPEC.md` table are not built.
- Who may call it: it runs over stdio on the developer's machine only; it is not deployed
  and is not reachable from the live site. It has no user and no token, and it only reads
  a static `lectures.json` file, so it grants no access to user or booking data.
- How I checked: read `mcp-server/server.js`; CI job `mcp` runs `check.mjs` against it.
