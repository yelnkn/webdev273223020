
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-booking-session-secret';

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

  await db.pool.end();
});

// Authentication route tests.

test('[AC-10] GET /login renders the login page', async () => {
  const res = await fetch(`${baseUrl}/login`);

  assert.equal(res.status, 200);

  const html = await res.text();
  assert.ok(html.includes('<html'));
  assert.ok(html.includes('CampusLab'));
});

test('[AC-10] Login rejects missing credentials', async () => {
  const res = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  });

  assert.equal(res.status, 400);
});

test('[AC-10] Login rejects invalid credentials', async () => {
  const res = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'student@example.com',
      password: 'wrongpassword'
    })
  });

  assert.equal(res.status, 401);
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


test('[AC-29] Authenticated users can view all bookings and who created them', async () => {
  const res = await fetch(`${baseUrl}/bookings/all`, {
    headers: { cookie }
  });

  assert.equal(res.status, 200);

  const bookings = await res.json();
  assert.ok(Array.isArray(bookings));
  assert.ok(bookings.length > 0);
  assert.ok(bookings.some(booking =>
    booking.lab_name &&
    booking.workstation_name &&
    booking.booked_by &&
    booking.start_time &&
    booking.end_time
  ));
});

test('[AC-29] Unauthenticated users cannot view all bookings', async () => {
  const res = await fetch(`${baseUrl}/bookings/all`);
  assert.equal(res.status, 401);
});
