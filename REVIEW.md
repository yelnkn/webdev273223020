# Review of nfarmaki/webdev-273223025 (Book Club Manager)

Reviewed commit: `c41190eb1572764284b8b0e9ad303e14ef33bf41` (branch `main`, 13 December 2026, 01:15 +02:00)

Reviewed in a Codespace on the partner's repository, read-only: nothing was pushed to it, and nothing
was sent to the partner's live site. The raw output of each agent pass is kept outside this repository.

## How the review was done

| Pass | Tool | Scope | Notes |
| --- | --- | --- | --- |
| Pass 1 | Gemini CLI v0.73.0, `gemini-3.5-flash-lite`, API key | `src/routes`, `src/services`, `src/data`, then `src/infra`, `src/mcp`, `mcp-server/server.js`, `src/app.js`, `public/js/api.js` | Skeptical-reviewer prompt, run in two parts because the free tier allows 250,000 input tokens per minute; the first attempt on the whole repository hit that limit and was cancelled. The partner's `.gemini/settings.json` was moved aside so their `AGENTS.md` and MCP server were not loaded. Every request to run a command or change a file was declined. |
| Pass 2 | Claude (Opus 5.5), a separate session | The whole code base, the git history, and the front end loaded in headless Chromium with a stubbed API | Different tool and different prompt from pass 1. Nothing was run against the live site. |
| Manual | Me | Every agent finding re-read against the code; `npm ci` and `npm audit`; the areas agents miss (MCP data access, authorization on every write, the model feature, ticked items in `docs/UI.md`) | Verdicts and severities below are mine. |

## Findings

Severity is my judgement of the harm to this app's users if the finding were used against the live site.

| ID | Title | Severity | Location | Source pass | Verdict | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | MCP access tokens cannot be revoked and survive a password change | Medium | `src/data/repos.js` lines 28-32; `src/data/repos.js` `removeOthersOf`; `mcp-server/server.js` line 8 | Pass 2 (C1) | confirmed | I read the code: the `tokens` repository has only `insert` and `findByHash`, so no token can be deleted. `changePassword` calls `removeOthersOf`, which runs `DELETE FROM sessions` only, never `session_tokens`. The comment at `mcp-server/server.js` line 8 says "an expired or revoked token stops working at once", which the code cannot do. A leaked `MCP_TOKEN` keeps acting as its owner for 30 days. |
| R2 | Google sign-in attaches to an existing password account by e-mail and keeps its password | Medium | `src/services/auth.js` `linkProvider`, lines 18-30 | Pass 2 (C2) | confirmed | I read the code: an existing user with the same e-mail is reused (`existing ? existing.id : ...`) and the Google identity is inserted, but `password_hash` is left as it is. Sign-up does not verify e-mail, so someone can register the victim's address first and keep password access after the victim signs in with Google. Documented by the author as a known limitation in `SPEC.md` (Constraints). |
| R3 | A malformed `currentBookId` reaches the database unchecked (500 on PostgreSQL) | Low | `src/services/clubs.js` lines 17-18 | Pass 2 (C3) | confirmed | I read the code: `capacity` is checked with `Number.isInteger` on line 14, but `currentBookId` goes straight to `repos.books.findById` without the `isValidId` check that `idParam` in `src/routes/http.js` applies to every other id. On PostgreSQL a value such as `"abc"` makes the query fail, which the error handler turns into a 500 instead of a 400. Not reproduced on PostgreSQL (needs Docker); evidence is the code path. |
| R4 | No limit on model calls | Low | `src/routes/clubs.js` line 41; `src/services/discussionAssistant.js` | Pass 2 (C4) | confirmed | I read the code: `POST /clubs/:id/meeting-suggestions` checks only that the caller is the host, and any signed-in user can create a club and become one. No limiter wraps the model call (compare `loginLimiter` on sign-in), so one person can use up the free Gemini quota and every other host gets the manual fallback. Not tested against the live site. |
| R5 | A meeting can be edited into the past | Low | `src/services/meetings.js` `createMeeting` / `updateMeeting` | Pass 2 (C5) | unsure | `createMeeting` refuses a start time in the past; `updateMeeting` uses the same parser but has no such check. `SPEC.md` AC-66 applies the two-year limit "on create and on edit", but AC-18 applies the past-time rule to scheduling only, so this may be intended (correcting a meeting that already happened). |
| R6 | Club-name links are 22 px tall although `docs/UI.md` ticks "touch targets are at least 44 pixels" | Low | `public/js/shared.js` line 86; `public/css/app.css` `.shelf__title a`; `docs/UI.md` lines 46-47 | Pass 2 (C6) | confirmed | The UI checklist's own evidence (line 47) says only the controls "on the host form" were measured. The club title on Open clubs and My shelf is a plain link with no `min-height` in its CSS rule. Pass 2 measured it at 22 px tall at 380 and 1280 px wide; I confirmed the checklist text and the code. |
| R7 | The per-address sign-in limit may group all users behind Render's proxy | Low | `src/app.js` `trust proxy` 1; `src/infra/loginLimiter.js` | Pass 2 (C7) | unsure | If Render adds more than one proxy hop, `req.ip` is a proxy address and 20 failed sign-ins from anyone would lock everyone out for 15 minutes. Confirming it needs requests to the partner's live site beyond what the rules allow, so it stays unsure. |
| R8 | Sign-in time reveals whether an e-mail has an account | Low | `src/services/auth.js` line 84 (Gemini said line 79) | Pass 1 (A1) | confirmed | I read the code: when the e-mail is unknown, `Boolean(user?.password_hash)` is false and the slow bcrypt check is skipped, so the answer comes back faster. Impact is close to nothing: `register` already answers 409 "An account with this e-mail already exists" (line 60), so the same fact is available without timing. |

## Precision per pass

Precision = confirmed ÷ (confirmed + false positives); unsure findings are left out.

| Pass | Findings | Confirmed | False positive | Unsure | Precision |
| --- | --- | --- | --- | --- | --- |
| Pass 1, Gemini | 1 | 1 (R8) | 0 | 0 | 1 / 1 = 100% |
| Pass 2, Claude | 7 | 5 (R1, R2, R3, R4, R6) | 0 | 2 (R5, R7) | 5 / 5 = 100% |

Precision hides what each pass missed. Gemini found 1 of the 6 confirmed issues: it read `mcp-server/server.js` and `src/mcp/tools.js` and called the MCP area clean, repeating the comment's claim that revoked tokens stop working instead of checking that nothing can revoke one (R1). Its one finding cited the wrong line. It also read the partner's `REVIEW.md` although the prompt told it to read no other files. Claude did not report the timing finding (R8). The two passes did not overlap at all.

## Confirmed issues no agent found

None. My manual pass checked:

- Dependencies: `npm ci` and `npm audit` report 0 vulnerabilities in 89 packages.
- Every agent finding against the code myself (table above). That is where the two agent mistakes showed up: Gemini's wrong line number for R8, and its "no actionable vulnerabilities" for the MCP server, which missed R1.

## Areas agents usually miss

- MCP server data access: every tool authenticates the token on each call (`src/mcp/tools.js`) and calls the same service function as its HTTP route, so the same rules apply. The weakness is the token's life, not the tools (R1).
- Authorization on every write: club update and delete, meetings and model suggestions go through `getClubAsHost`, the owner check; leaving a club is only possible for yourself; profile and password changes take only the signed-in user's id. No write was found that skips its ownership check.
- The model feature: only the pasted notes and the fixed tag list are sent to Gemini; the logs record the outcome and the duration, never the notes or the answer; the output is validated (exactly three questions, tags from the fixed list) before it is shown. The weak spot is cost, not data (R4).
- Ticked items in `docs/UI.md`: the touch-target claim is wider than its evidence (R6). Text contrast measured at least 8.48:1 and the page has a correct `lang` and title.
- Also checked and fine: CSRF (SameSite=Lax cookies and JSON-only request bodies), XSS (no `innerHTML`, strict Content-Security-Policy), SQL injection (parameters everywhere; `updateProfile` builds column names from a fixed map), secrets in git history (81 commits, placeholders only).

## Reported privately

R1 and R2 (Medium) were sent privately to the partner and the lecturer on 14 December 2026, not as public issues.

## Replies

My partner's review of my project is in `REVIEW.md` of nfarmaki/webdev-273223025; it reviewed my commit
`aab4c0e`. I checked each finding against my code. Five I fixed test first: the `test(Rn)` commit
failed in CI (red), then the `fix(Rn)` commit passed (green). One was already fixed before the review
arrived. Two I accept but have not fixed, with the reason. Two were marked unsure, and I reply to them
with evidence. I agree with the two false positives.

| Their ID | Finding | Verdict | Test commit (red) | Fix commit (green) | What changed, or why not |
| --- | --- | --- | --- | --- | --- |
| R1 | Every signed-in user gets every user's e-mail | Fixed | `21a3e2b` | `93c6cab` | "All bookings" now says "You" or "Another student"; no other user's e-mail or id leaves the server. Staff still see who booked their own labs in the staff panel. `SPEC.md` AC-29 is reworded to match. |
| R2 | Session cookie not `secure`, no `trust proxy` | Fixed | `158be77` | `1e71bce` | `lib/sessionConfig.js`: the cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` in production; `trust proxy` is 1 in production so the app knows Render's proxy ended HTTPS. |
| R3 | No CSRF protection | Fixed | `83f84ea` | `11a5be7` | `lib/sameOrigin.js`: any request that changes something is refused with 403 when the browser marks it cross-site (`Sec-Fetch-Site`) or its `Origin` is another host. Together with `SameSite=Lax` (R2). |
| R4 | Demo accounts with a published password | Accepted, not fixed | none | none | See below. |
| R5 | No rate limiting on sign-in and registration | Fixed | `b073996` | `d917250` | `lib/attemptLimiter.js`: 5 failed sign-ins per account from one address, or 20 per address, in 15 minutes, then 429; 10 registrations per address per hour. |
| R6 | Unexpected errors send their raw message | Fixed | `5012fd2` | `8386770` | `routes/bookingRoutes.js` sends a fixed "Internal Server Error" for any error without a known code and logs the real message on the server. |
| R7 | Sessions are lost on every restart | Accepted, not fixed | none | none | See below. |
| R8 | Pages and a role check live in route files (unsure) | Disputed | none | none | See below. |
| R9 | Two zip files of old source are committed | Fixed before the review arrived | none | `8ecc165` | I removed both zips on 14 December, after the reviewed commit and before the review reached me, so there was no failing test to write first. |
| R10 | The model prompt could be tricked (unsure) | Disputed | none | none | See below. |
| R11 | Health check gives too little detail (false positive) | Agree, no change | none | none | As they say, a short 503 is the safe choice. |
| R12 | Focus, labels and contrast (false positive) | Agree, no change | none | none | Measured in a browser for `docs/UI.md`: lowest contrast 5.33:1, 3 px focus outline on every field. |

**Checked again on the live site** (https://campuslab-c3lf.onrender.com, 14 December 2026, my own
account, single requests, after Render deployed the fixes):

- R2: in DevTools → Application → Cookies, `connect.sid` is marked HttpOnly, Secure and SameSite=Lax.
- R1: "All bookings" shows "You" for my booking and "Another student" for the others, with no e-mail addresses.
- R3: booking a workstation from the app's own page still works (the cross-site guard does not block it).
- Not about a finding, but seen on the way: three AI suggestion calls timed out after 12 seconds
  (Render log: "Booking suggestion model failed: The operation was aborted due to timeout"), and the
  keyword fallback answered each time, as designed.

**R4, accepted, not fixed.** The demo accounts are how the committee and I will show the app at the
defence on 18 December at the latest, so I keep them until then. I know the risk: anyone who reads the repository can
sign in as `staff@example.com`, add laboratories, and, after the R1 fix, see who booked the two labs
that account looks after. After the defence the fix is to read the demo password from an environment
variable on Render instead of the code. It stays listed as a gap in `READINESS.md`.

**R7, accepted, not fixed.** Low: nobody can read or change data because of it; everyone is signed out
when the free Render instance restarts. The fix needs a session store in PostgreSQL (a new migration
and a store class), which is more than I want to change days before the defence. It stays listed in
`READINESS.md`.

**R8, disputed.** My partner marked it unsure and found no layer skipped. Line 26 of
`routes/workstationRoutes.js` only decides whether to draw the staff panel; every staff action is
checked again in `services/staffService.js` (`requireStaff`, which reads the role from the database,
not the session), and test AC-37 shows a student gets 403 even when calling the staff API directly. Building the
HTML in the route file is a known structural weakness, already written down in `SPEC.md`; it is not a
security gap.

**R10, disputed.** The student's text is fenced as data in the prompt, but more importantly the app
never trusts the model's answer: `services/suggestionService.js` drops windows with impossible, past or
far-future dates and invalid times, clamps them to opening hours, and decides which workstations are
free from the real bookings. So "return dates in 1999" produces no suggestion at all. Tests AC-34 cover
exactly this with a fake client returning such answers.
