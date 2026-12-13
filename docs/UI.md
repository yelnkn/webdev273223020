# UI checklist

<!-- Exercise 4 hands this in. Tick an item only when you have checked it, and replace
     the "how I checked" line with what you actually did. An unticked box is not a
     failure: it is a gap you then write into READINESS.md. A ticked box you cannot
     demonstrate at the defence is worse than an unticked one. -->

"Modern" is not a style. It is a short list of things a user notices when they are
missing: the screen tells you what is happening, you can get through it with a keyboard,
the text is readable, and nothing jumps around while it loads.

Screens checked: the dashboard (`/workstations`) with the "Find a time with the assistant" panel, the free/booked marks in the booking form, and the staff panel that only staff accounts see; and the sign-in page. Screenshots were taken in headless
Chromium from the real page code, with the API answers stubbed for each state. They are in
`docs/screenshots/`.

## Layout and typography

- [x] **One spacing scale and one type scale.** Sizes come from a small set of design tokens, not from numbers typed where they were needed.
  - how I checked: both pages define `--text-xs` … `--text-3xl` plus `--text-display`, and `--space-0` … `--space-16` (2–64 px) in `:root`. A script lists every `font-size`, `padding`, `margin` and `gap` in the two `<style>` blocks: all of them are `var(--text-…)` or `var(--space-…)`. The only px value left is the 1200 px page width. Before this there were about 20 hand-typed font sizes and 30 spacing values.
- [x] **Responsive at 380, 768 and 1280 pixels wide.** No horizontal scrollbar, no text running under another element.
  - how I checked: rendered the page at all three widths; `document.documentElement.scrollWidth` equalled the viewport width every time (380, 768, 1280), so there is no horizontal scroll. Screenshots: `dashboard-content-380.png`, `dashboard-content-768.png`, `dashboard-content-1280.png`.
- [x] **Nothing jumps while the page loads.** Images and cards reserve their space before their content arrives.
  - how I checked: measured Cumulative Layout Shift in headless Chromium with a `PerformanceObserver` (`layout-shift`), the bookings answering after 700 ms, and a window tall enough to show the whole page. Before: 0.013 at 1280 px and 0.062 at 380 px (the "All bookings" panel and footer moved down when the lists filled). The fix gives "My bookings" and the bookings table a fixed height that scrolls, and reserves the status lines. After: 0.0001 at 1280 px (table column widths settling) and 0 at 380 px; under 0.1 counts as good.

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

- [x] **The main flow works with the keyboard alone.** Sign in, do the core action, sign out, without touching the mouse.
  - how I checked: a Playwright script used only Tab, Shift+Tab, typing and Enter: Tab ×2 to the email field, type, Tab to the password, Enter submits the sign-in form; Tab ×4 to "Select", Enter fills the workstation and moves focus to it; Tab to the start and end fields and type the dates; Tab to "Confirm booking", Enter → "Your workstation has been successfully booked."; Shift+Tab back to "Sign out", Enter → back on `/login`. The suggestion flow too: Tab to "When are you free?", type, Enter, Tab ×2 to "Book this", Enter books it. Screenshot: `keyboard-signout-focus.png`.
- [x] **The focused element is visible.** A `:focus-visible` outline that is not switched off.
  - update 2026-12-13: the first check only looked at a button. Text fields and selects had `outline: none` with a faint 12% glow instead, and the sign-in page had no `:focus-visible` rule. Both fixed: a script tabbing into the staff select and the sign-in email field now reads `outline: solid 3px` on each.
  - how I checked: pressed Tab in headless Chromium; the focused "Sign out" button has a computed `outline: solid 3px` from the `:focus-visible` rule. Screenshot: `dashboard-keyboard-focus.png`.
- [x] **Text contrast is at least 4.5:1.** Name the tool you measured with.
  - how I checked: a Playwright script computed the WCAG contrast ratio of every visible text node against its background. The first run found 3.67:1 for muted text, 4.14:1 for the "Bookable" tag and 4.33:1 for "Confirm booking". I darkened `--muted` (#718096 → #556070), `--green` (#23845c → #1b6b4a) and `--teal` (#27877e → #217770). After that the lowest ratio on the page is 5.33:1.
- [x] **The new screens have their states too.** Staff panel: loading ("Loading bookings in your laboratories..."), empty ("No bookings in your laboratories yet."), error ("Unable to load bookings for your laboratories. Please try again."), success ("Laboratory "Robotics Lab" added…") and readable refusals ("A laboratory with that name already exists"). Availability marks: "Checking which workstations are free...", "2 of 3 workstations are free then.", "No workstation is free for that whole period. Try another time.", "Could not check availability right now. You can still try to book."
  - how I checked: rendered the real page code as a staff account in headless Chromium with stubbed answers for each state; the staff page measured a lowest contrast of 5.33:1 and no target under 44 px; both staff forms were filled and submitted with the keyboard only (Tab ×25 to "New laboratory name", type, Enter; Tab, arrow key, Tab, type, Enter). Screenshots: `staff-content.png`, `staff-empty.png`, `staff-error.png`, `availability-marked.png`, `staff-keyboard.png`.
- [x] **Every input has a label** a screen reader reads, not just placeholder text.
  - how I checked: every input and select has a `<label for=…>`: email and password on sign-in and register, plus workstation, start, end, lab filter and date filter on the dashboard (`grep '<label' routes/*.js`).
- [x] **The page has a correct `<title>` and `lang`.**
  - how I checked: `<html lang="en">` on every page; titles are "Sign In | CampusLab", "Create Account | CampusLab" and "Dashboard | CampusLab".
- [x] **Touch targets are at least 44 pixels.**
  - how I checked: the same script measured every visible button, link, input and select. The first run found "Select" buttons at 36 px, "Link Google" at 23 px and the logo link at 37 px. I added `min-height: 44px` to them; the second run found nothing under 44 px.

## The model feature

- [x] **It shows that it is thinking.** A model call is slow and a free service may have been asleep; a frozen button is the worst possible answer.
  - how I checked: with `/suggestions` never answering, the button changes to "Thinking..." and is disabled, and the status line (`role="status"`) says "Asking the assistant. This can take a few seconds." Screenshot: `suggest-thinking.png`.
- [x] **It shows when it failed,** and the rest of the screen still works.
  - how I checked: with `/suggestions` answering 500, the panel says "The assistant could not suggest times right now. You can still book a workstation below." and the button is usable again (`suggest-failed.png`). When Gemini itself fails, the server falls back to keyword matching and the panel says so (`suggest-fallback.png`). The booking form, lists and sign-out work the same in both cases.
- [x] **The user can tell the model's suggestion from a fact.** It is labelled as a suggestion, not presented as data the app knows.
  - how I checked: every card carries a "Suggestion" tag and a dashed border (real bookings have a solid one), and a note above them says who produced them: "Suggested by the AI assistant from your message. Free workstations were checked against current bookings." or the keyword-fallback version. Screenshots: `suggest-model.png`, `suggest-fallback.png`.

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
| Keyboard: Sign out reached with Shift+Tab | ![sign out](screenshots/keyboard-signout-focus.png) |
| Model feature: thinking | ![thinking](screenshots/suggest-thinking.png) |
| Model feature: suggestions | ![suggestions](screenshots/suggest-model.png) |
| Model feature: one booked | ![booked](screenshots/suggest-booked.png) |
| Model feature: fallback | ![fallback](screenshots/suggest-fallback.png) |
| Model feature: nothing free | ![empty](screenshots/suggest-empty.png) |
| Model feature: failed | ![failed](screenshots/suggest-failed.png) |
| Model feature on the live site (Gemini) | ![live](screenshots/live-suggestions-gemini.png) |
| Booking form: free/booked marks for a period | ![availability](screenshots/availability-marked.png) |
| Staff panel: content and success | ![staff](screenshots/staff-content.png) |
| Staff panel: empty and a refusal | ![staff empty](screenshots/staff-empty.png) |
| Staff panel: error | ![staff error](screenshots/staff-error.png) |
| Staff panel by keyboard | ![staff keyboard](screenshots/staff-keyboard.png) |
