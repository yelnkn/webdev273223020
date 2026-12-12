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
