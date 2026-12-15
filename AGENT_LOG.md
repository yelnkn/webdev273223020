# Agent log

One entry per agent session, newest at the bottom. Be honest: what went wrong is the useful part.

<!-- Copy this block for each session:

## YYYY-MM-DD · <short title>
- Goal:
- Delegated:
- Checkpoints:
- Went wrong:
- Changed by hand:

-->
## 2026-10-06 · MCP tool description experiment
- Goal: Connect Gemini CLI to my MCP server and test whether it could discover and use `find_lecture` without naming the tool.
- Delegated: Asked Gemini to answer what lecture 7 covers using the available MCP tools.
- Checkpoints: Gemini successfully connected to `my-project`, selected `find_lecture(number: 7)`, returned the lecture information, and `/stats` reported 24,089 input tokens and 88 output tokens.
- Went wrong: The first npm self-check initially failed because the `mcp` npm script had not been added yet. Running the server directly worked correctly.
- Changed by hand: Changed the `find_lecture` description to a vaguer description for the experiment, then created `package.json` and added the `mcp` script with `npm pkg set scripts.mcp="node mcp-server/server.js"`. The final npm self-check passed 12/12 checks.

## 2026-11-17 · Slice 2: Workstation Booking
- Goal: Implement workstation booking and cancellation using actual start/end timestamps.
- Autonomy: Inspect and propose plans, but ask before every file edit and shell command.
- Checkpoints: Acceptance criteria review, implementation plan approval, each implementation step, tests, and commits.
- Went wrong:
- Changed by hand:

### Implementation Plan

## Final Implementation Plan: Exercise 3, Slice 2 (Workstation Booking)

### 1. Database & Connection Lifecycle (`data/db.js`, `data/workstationRepository.js`)
- **Connection Management:** `db.getDb()` opens a SQLite database handle. Transactions (`BEGIN IMMEDIATE`, overlap `SELECT`, `INSERT`, `COMMIT`/`ROLLBACK`) execute on a single dedicated connection acquired via `db.getDb()`, with cleanup in `finally`.
- **Fresh-Database Testing:** Tests set `process.env.DB_PATH` to a temporary path before calling `initDb()`, ensuring clean database initialization.

### 2. Service Layer (`services/workstationService.js`)
- **Validation:** Verifies ISO 8601 timestamps with timezone, `end_time > start_time`, future start time, and workstation existence (throwing 404 if missing).
- **Overlap & Creation:** Enforces half-open interval overlap `[start, end)` (adjacent bookings allowed).
- **Authorization & Ownership:** Receives `userId` from routes. Validates booking existence and ownership (throwing 403 if unauthorized) before cancellation.

### 3. API Routes & MCP Integration (`routes/`, `mcp-server/`)
- **HTTP Routes:** Manages session auth (`req.session.user`), passes `userId` to services, and maps results to HTTP statuses (201, 204, 200, 400, 401, 403, 404, 409).
- **MCP Server:** Preserves existing lecture tools and adds `list_labs`, `list_available_workstations`, and `list_my_bookings`, delegating exclusively to service functions.

### 4. Test Mapping (AC-13 through AC-28)
- `AC-13`: `should allow authenticated user to book an existing workstation with start and end times`
- `AC-14`: `should reject booking times that lack valid ISO 8601 format or timezone information`
- `AC-15`: `should reject booking where end time is not later than start time`
- `AC-16`: `should reject booking where start time is not in the future`
- `AC-17`: `should refuse overlapping bookings while permitting adjacent intervals [start, end)`
- `AC-18`: `should return HTTP 201 Created upon successful booking creation`
- `AC-19`: `should return HTTP 400 Bad Request for invalid/missing timestamps or non-future times`
- `AC-20`: `should return HTTP 409 Conflict when booking a workstation during a conflicting time`
- `AC-21`: `should return HTTP 401 Unauthorized when an unauthenticated user attempts to book`
- `AC-22`: `should allow authenticated user to view a list of their own bookings`
- `AC-23`: `should allow authenticated user to cancel their own booking`
- `AC-24`: `should return HTTP 403 Forbidden when attempting to cancel another user's booking`
- `AC-25`: `should return HTTP 404 Not Found when attempting to cancel a nonexistent booking`
- `AC-26`: `should return HTTP 401 Unauthorized when unauthenticated user attempts cancellation`
- `AC-27`: `should return HTTP 204 No Content upon successful booking cancellation`
- `AC-28`: `should verify UI renders loading, empty, and error states and supports booking/cancellation`
- Additional: `should return HTTP 404 Not Found when attempting to book a nonexistent workstation`

### Changed in review:
- Ensured session authentication remains in HTTP routes/middleware, passing `userId` to service functions without service-layer dependency on `req.session`.
- Added explicit test case for booking a nonexistent workstation returning HTTP 404.
- Specified single connection transaction lifecycle (`BEGIN IMMEDIATE` to `COMMIT`/`ROLLBACK`) for SQLite concurrency safety.
- Mapped individual test names for every AC-13 through AC-28 without grouping.



## 2026-12-12 · All bookings and expanded labs
- Goal: Let authenticated users inspect every reservation, including its laboratory, workstation, time range, and booking account; seed additional laboratories.
- Changed: Added an authenticated all-bookings API and dashboard table with laboratory/date filters; added joined booking details; seeded Programming, Networking, Multimedia, and Engineering labs with one workstation each using conflict-safe inserts.
- Tests: Added AC-29 all-bookings service/route tests and AC-30 idempotent seed test.
- Verification: JavaScript syntax checks passed. Full tests and coverage require the project's configured test database and were not run in this packaged workspace.

## 2026-12-12 · Exercise 4: readiness report and UI checks
- Goal: Finish Exercise 4 in the repository: READINESS.md, the UI checklist with evidence, the rendering table in SPEC.md, and fixes for the UI problems found.
- Delegated: Claude read the code, scanned the working tree and the two committed zip files for secrets (none found), rendered the dashboard in headless Chromium with stubbed API answers to screenshot the loading, content, empty and error states at 380/768/1280 px, and measured text contrast and touch-target sizes with a script.
- Checkpoints: contrast and touch-target measurements before and after the fix; `node --check` on both edited route files; `node checks/ex4.mjs` and `node checks/ex2.mjs`.
- Went wrong: The first measurement found real failures: muted text at 3.67:1, the "Bookable" tag at 4.14:1, "Confirm booking" at 4.33:1, and buttons/links at 23–37 px. Fixed by darkening three colour tokens and adding `min-height: 44px`; the lowest contrast is now 5.33:1. `npm test` and `npm run coverage` were NOT run in this session: no dependencies could be installed and there is no test database, so CI is the evidence for those.
- Changed by hand: Still to do by hand: create the Neon database and the Render Docker service, register the Render callback URL with Google OAuth, fill `liveUrl` in course.json, and test the PENDING items in READINESS.md (database outage, rollback, persistence after redeploy, two-account access control, network waterfall).

## 2026-12-13 · UI checklist gaps and the booking-suggestion model feature
- Goal: Close the three UI checklist items that were not met (type/spacing scale, layout shift while loading, keyboard-only flow) and build the model feature: "I'm free this weekend afternoon" → bookable workstation slots.
- Delegated: Claude wrote `lib/geminiClient.js`, `services/suggestionService.js`, `routes/suggestionRoutes.js`, the dashboard panel, and tests (`suggestionService`, `geminiClient`, `suggestionRoutes`); added design tokens to both pages; measured layout shift and walked the keyboard flow with Playwright scripts.
- Checkpoints: the service and client tests ran locally with coverage: 19 + 6 tests, 100% lines/branches/functions; the route tests need the test database and run in CI. Layout shift measured before (0.013 / 0.062) and after (0.0001 / 0). Contrast and touch targets re-measured with the new panel open (lowest 5.33:1, nothing under 44 px).
- Design decision: the model only turns the message into time windows; the service checks real bookings, so the model cannot invent availability. Only the message, date and opening hours are sent; the message is never logged.
- Went wrong: the first layout-shift measurement read 0 because only the visible window counts; measuring the whole page showed the real shift. The first fix (min-height) was not enough because three bookings grew past it; a fixed, scrolling height fixed it. The provider-timeout test ended early because `AbortSignal.timeout` does not keep Node running; the fake fetch now holds a timer.
- Changed by hand: `GEMINI_API_KEY` still has to be added in Render for the live site to use Gemini; until then it uses the keyword fallback.

## 2026-12-13 · Course project gaps: migrations, staff, availability, MCP tools, traceability
- Goal: Meet every requirement on the course project page before the defence: numbered migrations, the unbuilt AC-3/AC-7/AC-8, booking tools on the MCP server, a test title for every acceptance criterion, and a written reason for the model choice.
- Delegated: Claude wrote `migrations/001–003`, `data/migrate.js` (runs each file once, in a transaction, under an advisory lock, recorded in `schema_migrations`), `data/staffRepository.js`, `services/staffService.js`, `routes/staffRoutes.js`, `routes/availabilityRoutes.js`, the staff panel and availability marks on the dashboard, `mcp-server/bookingTools.js`, and the tests `migrations`, `staffService`, `staffRoutes`, `ac01_ac09_core`, `mcpBookingTools`, `mcpWiring`.
- Design decisions: staff permissions are checked in the service from the database role and the `lab_staff` many-to-many table, not from the session. The MCP server acts as one ordinary student account signed in with the same `authenticate` as the login page, and refuses staff accounts. Migrations use `IF NOT EXISTS` so the live database, created before migrations existed, is adopted without changes.
- Checkpoints: all new route and service tests passed in CI against the Neon test branch on the first run; services stayed at 100% coverage. MCP tests ran locally (8/8) and `mcp-server/check.mjs` still passes 12/12. UI checked in headless Chromium: staff panel states, contrast 5.33:1 minimum, keyboard-only use of both staff forms.
- Went wrong: the focus check from Lab 4 had only looked at a button; text fields and selects had `outline: none` and the sign-in page had no `:focus-visible` rule. Fixed on every page. Two CI runs overlapped again and wiped each other's test data (one false failure last night); CI now runs one at a time. dotenv prints to stdout, which would corrupt the MCP protocol; the server now sends console.log to stderr.
- Changed by hand: nothing yet. To verify on the live site: sign in as `staff@example.com`, add a lab and a workstation, and see students' bookings.

## 2026-12-14 · Exercise 5: review pass on the partner's project (Claude)
- Goal: One agent review pass of nfarmaki/webdev-273223025 at commit c41190eb1572764284b8b0e9ad303e14ef33bf41, as the second, independent pass next to the Gemini CLI pass.
- Delegated: Claude read the code (routes, services, repositories, MCP tools, model client, migrations), scanned the full git history for secrets, and loaded the partner's front end in headless Chromium with a stubbed API to measure contrast and touch targets. Nothing was run against the partner's live site and nothing was pushed to their repository.
- Output: seven candidate findings saved outside the repository (`review-pass-claude.md`), each with a file and line and a way to reproduce it, plus a list of areas checked and found fine. The verdicts and severities are mine to decide after reproducing each finding.
- Went wrong: `npm audit` and a local Postgres run could not happen in the agent's workspace (no network for packages, no Docker); both are left for my own manual pass in the Codespace.

## 2026-12-14 · Exercise 5: Gemini CLI review pass and triage
- Goal: The first, independent agent pass on nfarmaki/webdev-273223025 at c41190eb, then my own triage of both passes into REVIEW.md.
- Delegated: Gemini CLI (gemini-3.5-flash-lite, API key) with the skeptical-reviewer prompt, in a Codespace on the partner's repository, with their `.gemini/settings.json` moved aside. Every request to run a command or edit a file was declined.
- Discarded session: the first attempt on the whole repository read about 20 files and then hit the free-tier limit of 250,000 input tokens per minute (236,603 input, 800 output tokens); `gemini-2.5-pro` was refused as no longer available. Cancelled and re-run in two smaller parts.
- Output: one finding (login timing, cited at line 79; the code is at line 84) and "no actionable vulnerabilities" for the MCP and infrastructure code, which missed the unrevocable tokens. It also read the partner's REVIEW.md although the prompt said not to.
- Triage: I checked every finding of both passes in the partner's code myself and gave the verdicts and severities in REVIEW.md (6 confirmed, 2 unsure, 0 false positives). `npm audit`: 0 vulnerabilities. Claude formatted REVIEW.md from my verdicts and evidence.

## 2026-12-14 · Exercise 5 Part B: fixing the partner's findings, test first
- Goal: Answer every finding in my partner's review of my project (their REVIEW.md, at my commit aab4c0e): fix the ones that can be fixed safely before the defence, test first, and reply to the rest with reasons or evidence.
- Delegated: Claude wrote one regression test per finding (`tests/review_r1…r6`), pushed it alone and checked CI went red for exactly that test, then wrote the fix and checked CI went green: R6 (fixed error message), R2 (cookie and trust proxy, `lib/sessionConfig.js`), R3 (cross-site guard, `lib/sameOrigin.js`), R1 (no other students' e-mails in All bookings), R5 (sign-in and registration limits, `lib/attemptLimiter.js`). No existing test was changed.
- My decisions: R4 (demo password) and R7 (sessions in memory) accepted but not fixed before the defence, with the reasons in REVIEW.md; R8 and R10 disputed with evidence; R9 was already fixed; R11 and R12 agreed as false positives. R1 changes what students see, so AC-29 in SPEC.md was reworded.
- Went wrong: in the red run for R3, the fourth test failed only because the third test's cross-site sign-out was not yet blocked and signed the test user out; with the fix all four pass. The cloud workspace restarted once mid-way; nothing was lost.

## 2026-12-15 · Final checks before the defence
- Goal: Run every course check before the defence.
- Found: `checks/ex3.mjs` failed "the model call lives outside the HTTP layer": `routes/suggestionRoutes.js` created the Gemini client itself. Claude moved that wiring into `lib/suggestions.js`; the route now only handles the request and calls the service. Behaviour is unchanged; the suggestion tests still pass.
- Results: ex2 32/32, ex3 17/18 and ex4 31/33 in the agent's workspace (the remaining failures need the test database or internet, which CI and the Codespace have), ex5 16/16, MCP check 12/12.
