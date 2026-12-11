
const path = require('path');
const os = require('os');
const fs = require('fs');
const http = require('http');

const tempDbPath = path.join(
  os.tmpdir(),
  `test-db-bookings-${Date.now()}-${Math.random().toString(36).substring(7)}.sqlite`
);

process.env.DB_PATH = tempDbPath;
process.env.SESSION_SECRET = 'test-booking-session-secret';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app');
const { initDb } = require('../data/db');

let server;
let baseUrl;
let cookie;

before(async () => {
  await initDb();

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
    body: JSON.stringify({
      email: 'student@example.com',
      password: 'password123'
    })
  });

  assert.equal(loginRes.status, 200);

  const rawCookie = loginRes.headers.get('set-cookie');
  cookie = rawCookie ? rawCookie.split(';')[0] : '';

  assert.ok(cookie, 'Login should provide a session cookie');
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  for (const suffix of ['', '-wal', '-shm']) {
    const file = tempDbPath + suffix;
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  }
});

test('[AC-21] Unauthenticated users cannot access bookings', async () => {
  const res = await fetch(`${baseUrl}/bookings`);

  assert.equal(res.status, 401);
});

test('[AC-21] Unauthenticated users cannot create bookings', async () => {
  const res = await fetch(`${baseUrl}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  });

  assert.equal(res.status, 401);
});

test('[AC-13, AC-18] Authenticated user can create a booking', async () => {
  const startAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const endAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  const res = await fetch(`${baseUrl}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      cookie
    },
    body: JSON.stringify({
      workstationId: 1,
      startAt,
      endAt
    })
  });

  assert.equal(res.status, 201);

  const booking = await res.json();
  assert.ok(booking.id);
  assert.equal(booking.workstation_id, 1);
});

test('[AC-19] Invalid booking request returns 400', async () => {
  const res = await fetch(`${baseUrl}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      cookie
    },
    body: JSON.stringify({})
  });

  assert.equal(res.status, 400);
});

test('[AC-20] Overlapping booking returns 409', async () => {
  const startAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const endAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  const res = await fetch(`${baseUrl}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      cookie
    },
    body: JSON.stringify({
      workstationId: 1,
      startAt,
      endAt
    })
  });

  assert.equal(res.status, 409);
});

test('[AC-22] Authenticated user can list their bookings', async () => {
  const res = await fetch(`${baseUrl}/bookings`, {
    headers: { cookie }
  });

  assert.equal(res.status, 200);

  const bookings = await res.json();
  assert.ok(Array.isArray(bookings));
  assert.ok(bookings.length > 0);
});

test('[AC-23, AC-27] User can cancel their booking', async () => {
  const startAt = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
  const endAt = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString();

  const createRes = await fetch(`${baseUrl}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      cookie
    },
    body: JSON.stringify({
      workstationId: 1,
      startAt,
      endAt
    })
  });

  assert.equal(createRes.status, 201);
  const booking = await createRes.json();

  const deleteRes = await fetch(`${baseUrl}/bookings/${booking.id}`, {
    method: 'DELETE',
    headers: { cookie }
  });

  assert.equal(deleteRes.status, 204);
});

test('[AC-25] Cancelling a nonexistent booking returns 404', async () => {
  const res = await fetch(`${baseUrl}/bookings/999999`, {
    method: 'DELETE',
    headers: { cookie }
  });

  assert.equal(res.status, 404);
});

test('[AC-26] Unauthenticated users cannot cancel bookings', async () => {
  const res = await fetch(`${baseUrl}/bookings/1`, {
    method: 'DELETE'
  });

  assert.equal(res.status, 401);
});