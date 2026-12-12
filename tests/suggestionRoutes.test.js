process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-suggestion-session-secret';

const http = require('http');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const app = require('../app');
const db = require('../data/db');

let server;
let baseUrl;
let cookie;

before(async () => {
  await db.initDb();

  const connection = await db.getDb();
  try {
    await connection.query(
      'TRUNCATE TABLE bookings, workstations, labs, users RESTART IDENTITY CASCADE'
    );
  } finally {
    connection.release();
  }

  await db.initDb();

  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      baseUrl = `http://localhost:${server.address().port}`;
      resolve();
    });
  });

  const loginRes = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@example.com', password: 'password123' })
  });
  assert.equal(loginRes.status, 200);
  cookie = loginRes.headers.get('set-cookie').split(';')[0];
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await db.pool.end();
});

function suggest(body, headers = { Cookie: cookie }) {
  return fetch(`${baseUrl}/suggestions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
}

test('[AC-35] POST /suggestions without a session returns 401', async () => {
  const res = await suggest({ text: 'tomorrow' }, {});
  assert.equal(res.status, 401);
});

test('[AC-35] POST /suggestions with empty text returns 400', async () => {
  const res = await suggest({ text: '  ' });
  assert.equal(res.status, 400);
  assert.ok((await res.json()).error);
});

test('[AC-35] POST /suggestions with no body text returns 400', async () => {
  const res = await suggest({});
  assert.equal(res.status, 400);
});

test('[AC-31] POST /suggestions returns free seeded workstations for "tomorrow afternoon"', async () => {
  const res = await suggest({ text: 'tomorrow afternoon' });
  assert.equal(res.status, 200);

  const result = await res.json();
  // Tests have no model client, so the fallback answers (AC-33).
  assert.equal(result.source, 'fallback');
  assert.ok(result.suggestions.length > 0);

  const [first] = result.suggestions;
  assert.ok(first.workstationName);
  assert.ok(first.labName);
  assert.ok(new Date(first.startTime) > new Date());
});

test('[AC-32] a suggestion can be booked as offered', async () => {
  const { suggestions } = await (await suggest({ text: 'tomorrow afternoon' })).json();
  const [first] = suggestions;

  const res = await fetch(`${baseUrl}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ workstationId: first.workstationId, startAt: first.startTime, endAt: first.endTime })
  });
  assert.equal(res.status, 201);

  // The booked slot is not offered again for that workstation.
  const again = await (await suggest({ text: 'tomorrow afternoon' })).json();
  assert.ok(!again.suggestions.some((s) =>
    s.workstationId === first.workstationId && s.startTime === first.startTime));
});
