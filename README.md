# CampusLab

CampusLab lets students at a university book lab workstations for a time slot, and lets lab staff manage their laboratories. A student can also write when they are free ("I'm free this weekend afternoon") and get bookable times suggested by an AI assistant.

**Live site:** https://campuslab-c3lf.onrender.com (free hosting: the first request after a quiet period can take about 50 seconds)

| Demo account | Password | Role |
| --- | --- | --- |
| `student@example.com` | `password123` | Student |
| `staff@example.com` | `password123` | Staff for Main Computer Lab and Programming Lab |

You can also register a new account or sign in with Google.

## What it does

- **Book a workstation:** choose a start and end time; the list marks each workstation "(free)" or "(booked)" for that period. Overlapping bookings are refused.
- **My bookings and All bookings:** see and cancel your own bookings; see every booking, filtered by laboratory or date.
- **Find a time with the assistant:** describe when you are free; Gemini turns the words into time windows, and the app itself checks which workstations are really free. If Gemini is slow or unavailable, a keyword matcher answers instead, and the page says so.
- **Staff panel** (staff accounts only): add laboratories and workstations, and see who booked the workstations in your laboratories.
- **MCP server:** an AI assistant can list workstations, check availability, and book or cancel workstations as one ordinary student account, through the same rules as the website.

## Built with

Node.js and Express, PostgreSQL (Neon), plain HTML, CSS and JavaScript, bcrypt for passwords, Google sign-in, and the Gemini API. Deployed on Render from the `Dockerfile`; GitHub Actions runs the tests on every push, and Render deploys only after they pass.

## Run it locally

You need Node.js 22 and a PostgreSQL database (a free Neon branch works).

```bash
npm install
cp .env.example .env    # then fill in the values, see below
npm start               # http://localhost:3000
```

| Variable | Needed for |
| --- | --- |
| `DATABASE_URL` | The database; the app will not start without it |
| `SESSION_SECRET` | Signing the session cookie; any long random text |
| `TEST_DATABASE_URL` | The tests only; a separate database, because the tests empty every table |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google sign-in (optional; password sign-in works without it) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | The AI assistant (optional; without it the keyword matcher answers) |

On start the app runs the numbered migrations in `migrations/` and adds the demo accounts and laboratories.

## Tests

```bash
npm test          # every test, against TEST_DATABASE_URL
npm run coverage  # services must reach 100% lines, branches and functions; the whole project 80%
```

Every acceptance criterion in `SPEC.md` (AC-1 to AC-40) is named in the title of a test that proves it.

## MCP server

```bash
MCP_USER_EMAIL=student@example.com MCP_USER_PASSWORD=password123 npm run --silent mcp
```

It talks JSON-RPC over standard input and output and needs `DATABASE_URL` too. Tools: `list_workstations`, `check_availability`, `list_my_bookings`, `book_workstation`, `cancel_my_booking`, and the two lecture tools from Exercise 1. It refuses to act as a staff account.

## Project layout

| Folder | What is in it |
| --- | --- |
| `routes/` | HTTP only: reads the request, calls a service, sends a status code |
| `services/` | The rules and permission checks |
| `data/` | The only place with SQL |
| `lib/` | The Gemini client, the only file that talks to the model provider |
| `migrations/` | Numbered SQL files, one per schema change |
| `mcp-server/` | The MCP server and its booking tools |
| `tests/` | The automated tests |

## More documents

- [SPEC.md](SPEC.md): what the app must do, the acceptance criteria and design decisions
- [READINESS.md](READINESS.md): whether it is ready for real use, with evidence and known gaps
- [docs/UI.md](docs/UI.md): the UI checklist with screenshots
- [REVIEW.md](REVIEW.md): my Exercise 5 review of a classmate's project, and replies to theirs
- [AGENTS.md](AGENTS.md) and [AGENT_LOG.md](AGENT_LOG.md): how the AI agent was instructed, and what it did each session
