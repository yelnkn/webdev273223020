# UI checklist

<!-- Exercise 4 hands this in. Tick an item only when you have checked it, and replace
     the "how I checked" line with what you actually did. An unticked box is not a
     failure: it is a gap you then write into READINESS.md. A ticked box you cannot
     demonstrate at the defence is worse than an unticked one. -->

"Modern" is not a style. It is a short list of things a user notices when they are
missing: the screen tells you what is happening, you can get through it with a keyboard,
the text is readable, and nothing jumps around while it loads.

Screen checked: the dashboard (`/workstations`). Screenshots were taken in headless
Chromium from the real page code, with the API answers stubbed for each state. They are in
`docs/screenshots/`.

## Layout and typography

- [ ] **One spacing scale and one type scale.** Sizes come from a small set of design tokens, not from numbers typed where they were needed.
  - how I checked: not met. Colours are tokens in `:root`, but there are about 20 hand-typed `font-size` values (`grep font-size routes/workstationRoutes.js | sort | uniq -c`). Listed as gap 6 in READINESS.md.
- [x] **Responsive at 380, 768 and 1280 pixels wide.** No horizontal scrollbar, no text running under another element.
  - how I checked: rendered the page at all three widths; `document.documentElement.scrollWidth` equalled the viewport width every time (380, 768, 1280), so there is no horizontal scroll. Screenshots: `dashboard-content-380.png`, `dashboard-content-768.png`, `dashboard-content-1280.png`.
- [ ] **Nothing jumps while the page loads.** Images and cards reserve their space before their content arrives.
  - how I checked: not met. The labs are server-rendered and do not move, but the "My bookings" list and the "All bookings" table grow when their data arrives, which pushes the content below down. Not measured with a CLS tool yet.

## The four states, on every screen

A screen that only handles "it worked" is a screen that lies to the user on the day it matters.

- [x] **Loading.** Something tells the user the app is working, within about 100 ms.
  - how I checked: answered `/bookings` with no response at all; the page shows "Loading your bookings..." and "Loading all bookings..." straight away (they are in the HTML, `role="status"`). Screenshot: `dashboard-loading-1280.png`.
- [x] **Empty.** The screen says what this list is for and what to do next, instead of showing nothing.
  - how I checked: answered `/bookings` with `[]`; the page shows "You have no bookings yet. Choose a workstation to get started." and "There are no bookings yet." Screenshot: `dashboard-empty-1280.png`.
- [x] **Error.** A sentence a person can read. Never a raw JSON body, never a stack trace, never just "Error".
  - how I checked: answered `/bookings` and `/bookings/all` with HTTP 500; the page shows "Unable to load your bookings. Please try again." and the counter shows "—". Screenshot: `dashboard-error-1280.png`.
- [x] **Success.** The user can see that what they did took effect, without reloading the page to find out.
  - how I checked: after a successful `POST /bookings` the script shows "Your workstation has been successfully booked." and calls `loadBookings()` and `loadAllBookings()`, so the new booking appears without a reload (`routes/workstationRoutes.js`, booking form handler). Screenshot with a booking listed: `dashboard-content-1280.png`.

## Keyboard and accessibility

- [ ] **The main flow works with the keyboard alone.** Sign in, do the core action, sign out, without touching the mouse.
  - how I checked: only partly. All controls are native `<button>`, `<a>`, `<input>` and `<select>`, so they can be reached with Tab, but I have not yet gone through sign in → book → sign out with the keyboard alone on the live site.
- [x] **The focused element is visible.** A `:focus-visible` outline that is not switched off.
  - how I checked: pressed Tab in headless Chromium; the focused "Sign out" button has a computed `outline: solid 3px` from the `:focus-visible` rule. Screenshot: `dashboard-keyboard-focus.png`.
- [x] **Text contrast is at least 4.5:1.** Name the tool you measured with.
  - how I checked: a Playwright script computed the WCAG contrast ratio of every visible text node against its background. The first run found 3.67:1 for muted text, 4.14:1 for the "Bookable" tag and 4.33:1 for "Confirm booking". I darkened `--muted` (#718096 → #556070), `--green` (#23845c → #1b6b4a) and `--teal` (#27877e → #217770). After that the lowest ratio on the page is 5.33:1.
- [x] **Every input has a label** a screen reader reads, not just placeholder text.
  - how I checked: every input and select has a `<label for=…>`: email and password on sign-in and register, plus workstation, start, end, lab filter and date filter on the dashboard (`grep '<label' routes/*.js`).
- [x] **The page has a correct `<title>` and `lang`.**
  - how I checked: `<html lang="en">` on every page; titles are "Sign In | CampusLab", "Create Account | CampusLab" and "Dashboard | CampusLab".
- [x] **Touch targets are at least 44 pixels.**
  - how I checked: the same script measured every visible button, link, input and select. The first run found "Select" buttons at 36 px, "Link Google" at 23 px and the logo link at 37 px. I added `min-height: 44px` to them; the second run found nothing under 44 px.

## The model feature

- [ ] **It shows that it is thinking.** A model call is slow and a free service may have been asleep; a frozen button is the worst possible answer.
  - how I checked: not applicable yet: the Gemini assistant is not built (READINESS.md section 8).
- [ ] **It shows when it failed,** and the rest of the screen still works.
  - how I checked: not applicable yet: the feature is not built.
- [ ] **The user can tell the model's suggestion from a fact.** It is labelled as a suggestion, not presented as data the app knows.
  - how I checked: not applicable yet: the feature is not built.

## Decisions

- [x] **Dark mode, or a written decision not to have one.**
  - what I decided and why: no dark mode for now. The app is used briefly, mostly in daytime in the labs, and one well-checked light theme is better than two half-checked ones. The colours are already `:root` variables, so a `prefers-color-scheme: dark` block can be added later without touching the markup.

## Evidence

| State | Screenshot |
| --- | --- |
| Loading | ![loading](screenshots/dashboard-loading-1280.png) |
| Content | ![content](screenshots/dashboard-content-1280.png) |
| Empty | ![empty](screenshots/dashboard-empty-1280.png) |
| Error | ![error](screenshots/dashboard-error-1280.png) |
| 380 px | ![380](screenshots/dashboard-content-380.png) |
| 768 px | ![768](screenshots/dashboard-content-768.png) |
| Keyboard focus | ![focus](screenshots/dashboard-keyboard-focus.png) |

The model feature (thinking and failing) has no screenshots because it is not built yet.
