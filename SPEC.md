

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

| Tool | What it does | Who may call it |
| --- | --- | --- |
| list_labs | Returns the laboratories and their workstations stored in the database. | Signed-in students and staff |
| list_available_workstations | Returns workstations available for a requested date and time. | Signed-in students and staff |
| list_my_bookings | Returns the bookings belonging to the authenticated user. | Signed-in users |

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
| Staff management | Not built yet | — |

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
   Manages the PostgreSQL connection pool and initialization.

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
- [AC-11] After signing in successfully, the user sees the workstation list containing the seeded workstation records retrieved from the SQLite database.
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
- [AC-29] Authenticated users can view all bookings with laboratory, workstation, date, time, and booking-owner email, with filters by laboratory and date.
- [AC-30] The system seeds additional named laboratories with one workstation each, without creating duplicates on subsequent initialization.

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
| AC-1 to AC-9 | Original project requirements; not part of Exercise 3 verification |
| AC-10 | tests/ac10_auth.test.js |
| AC-11, AC-12 | tests/ac11_ac12_workstations.test.js |
| AC-13 to AC-20 | tests/bookingService.test.js, tests/bookingRoutes.test.js |
| AC-21 | tests/bookingRoutes.test.js |
| AC-22, AC-23 | tests/bookingService.test.js, tests/bookingRoutes.test.js |
| AC-24, AC-25 | tests/bookingService.test.js, tests/bookingRoutes.test.js |
| AC-26 | tests/bookingRoutes.test.js |
| AC-27 | tests/bookingService.test.js, tests/bookingRoutes.test.js |
| AC-28 | Manual browser verification |
| AC-29 | tests/bookingService.test.js, tests/bookingRoutes.test.js |
| AC-30 | Manual database verification; seeded by data/db.js |
| AC-31 | tests/suggestionService.test.js, tests/suggestionRoutes.test.js |
| AC-32 | tests/suggestionService.test.js, tests/suggestionRoutes.test.js |
| AC-33 | tests/suggestionService.test.js, tests/geminiClient.test.js |
| AC-34 | tests/suggestionService.test.js |
| AC-35 | tests/suggestionService.test.js, tests/suggestionRoutes.test.js |
| AC-36 | tests/suggestionService.test.js, tests/geminiClient.test.js |

## Spec vs Result

### Slice 1 verification

- AC-10: Passed. Seeded student login works with valid credentials. Automated tests also confirmed that incorrect passwords and unknown email addresses are rejected.
- AC-11: Passed. After login, the browser displayed Main Computer Lab and Workstation 1. Automated test passed.
- AC-12: Passed. An unauthenticated request to GET /workstations returned HTTP 302 and redirected to /login. Automated test passed.
- Database persistence: Passed. Deleting Workstation 1 directly from SQLite caused it to disappear after refreshing the workstation page. Restoring the database backup brought it back.

### Specification change

The initial specification did not explicitly require a browser-rendered workstation page or a redirect to the login screen. During implementation, these behaviours were made explicit for Slice 1 to ensure that the acceptance criteria could be verified through the browser.