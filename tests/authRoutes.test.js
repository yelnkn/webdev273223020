
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const app = require('../app');
const db = require('../data/db');

let server;
let baseUrl;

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

  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
  await db.pool.end();
});

test('[AC-10] GET /register displays the registration page', async () => {
  const response = await fetch(`${baseUrl}/register`);

  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Create your account/);
});

test('[AC-10] POST /register creates an account', async () => {
  const response = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      email: 'routeuser@example.com',
      password: 'securepass123'
    }),
    redirect: 'manual'
  });

  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/workstations');
});

test('[AC-10] POST /register rejects duplicate email addresses', async () => {
  const response = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      email: 'student@example.com',
      password: 'securepass123'
    })
  });

  assert.equal(response.status, 409);
});

test('[AC-10] POST /register rejects short passwords', async () => {
  const response = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      email: 'short@example.com',
      password: '1234567'
    })
  });

  assert.equal(response.status, 400);
});
test('[AC-10] Unauthenticated users cannot start Google account linking', async () => {
  const response = await fetch(`${baseUrl}/auth/google/link`);

  assert.equal(response.status, 401);
});

test('[AC-10] Google callback rejects invalid OAuth state', async () => {
  const response = await fetch(
    `${baseUrl}/auth/google/callback?code=fake-code&state=invalid-state`
  );

  assert.equal(response.status, 403);
});
