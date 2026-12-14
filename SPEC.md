

# Lab Booking

## Project option

Lab booking.

## Goals

- Students can view the available laboratories and their workstations.
- Students can check workstation availability for a selected date and time, book an available workstation, and cancel their own bookings.
- Staff can manage laboratories and workstations and view bookings.

## Non-goals

- The application will not process payments or charge booking fees.
- The application will not send email or SMS notifications.
- The application will not support recurring bookings.
- The application will not automatically assign workstations based on student preferences.

## Constraints

- The application must use Node.js, Express, PostgreSQL (Neon in production), and plain HTML, CSS, and JavaScript. (It used SQLite until Exercise 4, when it moved to Postgres so it could be deployed.)
- User passwords must be stored as secure hashes, never as plain text.
- The application must use a relational database and expose a REST API.

## The model feature

Booking suggestions: a student writes when they are free ("I'm free this weekend afternoon") and gets bookable times to choose from.

Why a text model, and why this job: students describe free time in loose, everyday words ("after lunch on Friday", "next 2 days at night"), which a fixed form or a keyword list handles badly; understanding that language is what a language model is good at. Vision and sound would add nothing here: the input is a sentence and the output is a few time windows. The model is used only for that interpretation step, which is cheap, easy to check, and has a deterministic fallback. Deciding availability stays in ordinary code against the database, because that must be exactly right, and a model can be confidently wrong. A small, fast Flash model was chosen over a larger one because the task needs little reasoning and the student is waiting for the answer.

- Model: Google Gemini (`gemini-3.7-flash` by default; `GEMINI_MODEL` changes it). The provider is named only in `lib/geminiClient.js`; the key comes from `GEMINI_API_KEY`.
- Input to the model: the student's message (at most 300 characters), today's date and weekday, the time zone (Europe/Sofia) and the lab opening hours (08:00–22:00). No user id, email address or booking data is sent.
- Output from the model: JSON time windows `{ date, from, to }` and a booking length in hours (1–4, default 2). The model only interprets the message.
- What the app does with it: drops windows that are not real dates, are in the past or more than 14 days ahead, or have invalid times; clamps them to opening hours; then finds free workstations itself against the real bookings and offers at most 6 slots (at most 3 per window), each bookable with one click. The model never decides availability, so it cannot invent a free workstation.
- When it fails: with no API key, an error status (such as 429), a timeout of 12 seconds, invalid JSON or no usable window, a deterministic keyword parser ("weekend", "tomorrow", "next 2 days", "this week", weekday names, "morning/noon/afternoon/evening/night", "3 hours") takes over. The screen says which one answered, and normal booking keeps working.

## Auth

- Local: Users can register and sign in using an email address and password. Passwords are stored using a secure password-hashing algorithm.
- Provider: Google OAuth 2.0 sign-in.
- Linking: A user can link Google sign-in to an existing local account only after verifying control of both identities. Accounts must never be merged based only on an unverified email address.

## MCP tools

The MCP server (`mcp-server/server.js`, `mcp-server/bookingTools.js`) keeps the two Exercise 1 tools and adds five booking tools. It acts as one ordinary student account, set in `MCP_USER_EMAIL` and `MCP_USER_PASSWORD` and signed in with the same `authService.authenticate` as the login page; it refuses to act as a staff account. Every booking tool calls the same service function as its HTTP route, so the same rules (validation, overlap, ownership) apply.

| Tool | What it does | Service function (same as the route) | Who may call it |
| --- | --- | --- | --- |
| find_lecture, list_lectures | Exercise 1 lecture tools, from `lectures.json`. | — | Anyone who runs the server |
| list_workstations | Laboratories and their workstations with IDs. | `workstationService.listLabsAndWorkstations` (`GET /workstations`) | The configured student account |
| check_availability | Which workstations are free for a whole period. | `workstationService.listAvailability` (`GET /workstations/availability`) | The configured student account |
| list_my_bookings | That student's own bookings. | `bookingService.listUserBookings` (`GET /bookings`) | The configured student account |
| book_workstation | Books a workstation for that student. | `bookingService.createBooking` (`POST /bookings`) | The configured student account |
| cancel_my_booking | Cancels one of that student's own bookings. | `bookingService.cancelBooking` (`DELETE /bookings/:id`) | The configured student account; others' bookings are refused |

## UI

Stack: Node.js and Express serve plain HTML, CSS, and JavaScript pages. PostgreSQL (Neon) is used for persistent relational data.

Screens:
- Sign-in and registration screen.
- Workstation list screen showing laboratories and workstation availability.
- My bookings screen showing the user's bookings and cancellation options.
- Staff management screen for managing laboratories, workstations, and bookings.

## Where each screen renders

| Screen | Renders on | Why |
| --- | --- | --- |
| Sign in (`/login`) | Server: full HTML from `routes/authRoutes.js` | Static form with no data to fetch; works without JavaScript and loads in one request. |
| Create account (`/register`) | Server | Same as sign in: a plain form posted to the server. |
| Dashboard: labs and workstations (`/workstations`) | Server: the HTML already contains the labs | The list is needed straight away and changes rarely, so it arrives with the page: no loading spinner and no extra request. |
| Dashboard: Find a time with the assistant | Browser: `POST /suggestions`, then `POST /bookings` for the chosen slot | The answer depends on what the student types, so it can only be fetched on demand; it may take a few seconds, so the page shows a "Thinking..." state instead of blocking the whole page. |
| Dashboard: My bookings, All bookings, booking form | Browser: `fetch('/bookings')`, `fetch('/bookings/all')`, `POST /bookings`, `DELETE /bookings/:id` | These change while the page is open; fetching them in the browser lets the user book and cancel and see the result without a full reload. |
| Dashboard: availability marks in the booking form | Browser: `GET /workstations/availability` when both times are chosen | Depends on the times the student picks, so it is fetched on demand; the dropdown then marks each workstation "(free)" or "(booked)". |
| Dashboard: staff panel (staff only) | Server renders the forms and the staff member's labs; browser does `POST /labs`, `POST /labs/:id/workstations`, `GET /staff/bookings` | The forms and the lab list are known when the page is built; adding things and the bookings list change while the page is open. |

## Architecture

A booking request follows these layers:

1. app.js
   Configures Express, middleware, sessions and routes.

2. routes/bookingRoutes.js
   Receives HTTP requests, checks authentication and calls the service.

3. services/bookingService.js
   Validates booking data, checks workstation existence,
   verifies ownership and applies booking rules.

4. data/bookingRepository.js
   Performs database operations for creating, retrieving
   and deleting bookings.

5. data/db.js
   Manages the PostgreSQL connection pool and initialization: it runs the
   migrations, then inserts the demo seed data.

6. migrations/00N_*.sql and data/migrate.js
   Every schema change is a numbered SQL file. The runner applies the files that
   have not run yet, in order, each in a transaction, records them in
   schema_migrations, and holds a Postgres advisory lock so two processes cannot
   migrate at once. A migration that has run is never edited.

Data model: users, labs, workstations, bookings, and lab_staff. A lab has many
workstations (one-to-many). lab_staff links users and labs many-to-many: a staff
member can look after several labs, and a lab can have several staff. Bookings
also link users and workstations many-to-many over time.

Staff (AC-7, AC-8): routes/staffRoutes.js → services/staffService.js →
data/staffRepository.js. The service reads the user's role from the database
and checks lab_staff, so a request cannot make itself staff.

The workstation page HTML is generated directly inside routes/workstationRoutes.js rather than using separate view files. This is one place where the implementation does not fully separate presentation from routing.

## Acceptance criteria

- [AC-1] A student can register with an email address and password, and the password is stored as a secure hash in the database.
- [AC-2] A student who signs in successfully can view the list of laboratories and their workstations retrieved from the database.
- [AC-3] A student can select a date and time and see which workstations are available during that period.
- [AC-4] A student can book an available workstation, and the booking is saved in the database with the correct student, workstation, and time.
- [AC-5] A student can cancel their own booking, and the booking is marked as cancelled or removed from the database.
- [AC-6] The system refuses a booking that overlaps an existing booking for the same workstation.
- [AC-7] Staff can add a laboratory and a workstation, and the new records appear in the database.
- [AC-8] Staff can view bookings for their laboratories and workstations.
- [AC-9] A user who is not signed in cannot access the protected workstation list.

### Slice 1: sign-in and workstation list

- [AC-10] A user can sign in using a seeded email address and password, and the credentials are verified against the stored password hash.
- [AC-11] After signing in successfully, the user sees the workstation list containing the seeded workstation records retrieved from the database.
- [AC-12] A user who is not signed in is redirected to the sign-in screen when attempting to open the protected workstation list.

### Slice 2: Workstation Booking

- [AC-13] An authenticated user can book an existing workstation by providing an actual start time and end time.
- [AC-14] Booking times must be valid ISO 8601 timestamps with timezone information.
- [AC-15] The end time of a booking must be later than the start time.
- [AC-16] All new bookings must be in the future.
- [AC-17] The system refuses bookings that overlap for the same workstation; intervals are [start, end).
- [AC-18] Successful booking creation returns HTTP 201 Created.
- [AC-19] Providing invalid or missing timestamps, an end time that is not later than the start time, or a booking start time that is not in the future returns HTTP 400 Bad Request.
- [AC-20] Attempting to book a workstation during a conflicting time returns HTTP 409 Conflict.
- [AC-21] An unauthenticated user attempting to book a workstation receives HTTP 401 Unauthorized.
- [AC-22] An authenticated user can view a list of their own bookings.
- [AC-23] An authenticated user can cancel their own booking.
- [AC-24] Attempting to cancel another user's booking returns HTTP 403 Forbidden.
- [AC-25] Attempting to cancel a nonexistent booking returns HTTP 404 Not Found.
- [AC-26] An unauthenticated user attempting to cancel a booking receives HTTP 401 Unauthorized.
- [AC-27] Successful cancellation of a booking returns HTTP 204 No Content.
- [AC-28] The UI allows an authenticated user to create and cancel bookings, and displays loading, empty, and error states.
- [AC-29] Authenticated users can view all bookings with laboratory, workstation, date and time, with filters by laboratory and date; each booking says "You" or "Another student" instead of the owner's e-mail (review finding R1: e-mails are visible only to staff, for their own labs, in the staff view).
- [AC-30] The system seeds additional named laboratories with one workstation each, without creating duplicates on subsequent initialization.

### Slice 4: Staff, availability, MCP and migrations

- [AC-37] Only staff can add laboratories or workstations or see bookings by laboratory; a student gets 403 and a visitor 401. Staff can add a workstation only to a laboratory they look after.
- [AC-38] A duplicate laboratory name, or a duplicate workstation name in the same laboratory, is refused with 409 Conflict.
- [AC-39] The MCP server offers five booking tools with descriptions of at least 20 characters; each calls the same service function as its HTTP route, acting as one ordinary student account, and refuses to act as staff.
- [AC-40] The schema is created by numbered SQL migrations; each runs once in order and is recorded, a failing migration is rolled back and not recorded, and lab_staff links users and labs many-to-many.

### Slice 3: Booking suggestions (the model feature)

- [AC-31] A signed-in user can describe when they are free in words and receives bookable suggestions, each with laboratory, workstation, start and end time.
- [AC-32] Suggestions never include a workstation that is already booked at that time or a slot that has already started, and there are at most six.
- [AC-33] When there is no model client, or the model fails, times out or returns unusable output, a keyword fallback answers, the result is marked `fallback`, and no personal text is logged.
- [AC-34] The model's answer is validated before use: impossible dates, past dates, dates more than 14 days ahead and invalid times are dropped, windows are clamped to opening hours 08:00–22:00, at most seven windows are used, and the booking length is 1–4 hours.
- [AC-35] `POST /suggestions` returns 401 without a session and 400 for empty text or text over 300 characters.
- [AC-36] Only the student's message, the date and the opening hours are sent to the model provider; no email address, user id or booking data.

## Traceability

| Criterion | Test |
| --- | --- |
| AC-1, AC-2 | tests/ac01_ac09_core.test.js |
| AC-3 | tests/staffService.test.js, tests/staffRoutes.test.js |
| AC-4, AC-5, AC-6 | tests/ac01_ac09_core.test.js |
| AC-7 | tests/staffService.test.js, tests/staffRoutes.test.js, tests/ac01_ac09_core.test.js |
| AC-8 | tests/staffService.test.js, tests/staffRoutes.test.js |
| AC-9 | tests/ac01_ac09_core.test.js |
| AC-10 | tests/ac10_auth.test.js, tests/authRoutes.test.js |
| AC-11, AC-12 | tests/ac11_ac12_workstations.test.js |
| AC-13 to AC-20 | tests/bookingService.test.js, tests/bookingRoutes.test.js |
| AC-21 | tests/bookingRoutes.test.js |
| AC-22, AC-23 | tests/bookingService.test.js, tests/bookingRoutes.test.js |
| AC-24, AC-25 | tests/bookingService.test.js, tests/bookingRoutes.test.js |
| AC-26 | tests/bookingRoutes.test.js |
| AC-27 | tests/bookingService.test.js, tests/bookingRoutes.test.js |
| AC-28 | tests/ac01_ac09_core.test.js (page content); browser checks in docs/UI.md |
| AC-29 | tests/bookingService.test.js, tests/bookingRoutes.test.js |
| AC-30 | tests/db_migration.test.js |
| AC-31 | tests/suggestionService.test.js, tests/suggestionRoutes.test.js |
| AC-32 | tests/suggestionService.test.js, tests/suggestionRoutes.test.js |
| AC-33 | tests/suggestionService.test.js, tests/geminiClient.test.js |
| AC-34 | tests/suggestionService.test.js |
| AC-35 | tests/suggestionService.test.js, tests/suggestionRoutes.test.js |
| AC-36 | tests/suggestionService.test.js, tests/geminiClient.test.js |
| AC-37, AC-38 | tests/staffService.test.js, tests/staffRoutes.test.js |
| AC-39 | tests/mcpBookingTools.test.js, tests/mcpWiring.test.js |
| AC-40 | tests/migrations.test.js |

## Spec vs Result

### Slice 1 verification

- AC-10: Passed. Seeded student login works with valid credentials. Automated tests also confirmed that incorrect passwords and unknown email addresses are rejected.
- AC-11: Passed. After login, the browser displayed Main Computer Lab and Workstation 1. Automated test passed.
- AC-12: Passed. An unauthenticated request to GET /workstations returned HTTP 302 and redirected to /login. Automated test passed.
- Database persistence: Passed. Deleting Workstation 1 directly from SQLite caused it to disappear after refreshing the workstation page. Restoring the database backup brought it back.

### Specification change

The initial specification did not explicitly require a browser-rendered workstation page or a redirect to the login screen. During implementation, these behaviours were made explicit for Slice 1 to ensure that the acceptance criteria could be verified through the browser.