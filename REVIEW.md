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

R1 and R2 (Medium) are to be sent privately to the partner and the lecturer, not as public issues. Not sent yet.

## Replies

Replies to the review of my own project (yelnkn/webdev273223020) go here: each finding fixed (with the commit) or disputed (with evidence). Waiting for my partner's review.
