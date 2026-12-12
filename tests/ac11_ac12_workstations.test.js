
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret-ws';

const http = require('http');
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

  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      const address = server.address();
      baseUrl = `http://localhost:${address.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await db.pool.end();
});

test('[AC-12] Unauthenticated GET /workstations redirects to /login', async () => {
  const res = await fetch(`${baseUrl}/workstations`, {
    redirect: 'manual'
  });

  assert.strictEqual(res.status, 302);

  const location = res.headers.get('location');
  assert.strictEqual(location, '/login');
});

test('[AC-11] Authenticated user can view workstation list containing seeded records', async () => {
  const loginRes = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'student@example.com',
      password: 'password123'
    })
  });

  assert.strictEqual(loginRes.status, 200);

  const rawCookie = loginRes.headers.get('set-cookie');
  const cookie = rawCookie ? rawCookie.split(';')[0] : '';

  const wsRes = await fetch(`${baseUrl}/workstations`, {
    headers: { cookie }
  });

  assert.strictEqual(wsRes.status, 200);

  const html = await wsRes.text();

  assert.ok(html.includes('Main Computer Lab'), 'Should contain lab name');
  assert.ok(html.includes('Workstation 1'), 'Should contain workstation name');
});

test('GET / redirects a visitor who is not signed in to /login', async () => {
  const res = await fetch(`${baseUrl}/`, { redirect: 'manual' });

  assert.strictEqual(res.status, 302);
  assert.strictEqual(res.headers.get('location'), '/login');
});

test('a dropped idle database connection is logged instead of crashing the process', () => {
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args.join(' '));

  try {
    assert.doesNotThrow(() => db.pool.emit('error', new Error('terminating connection')));
  } finally {
    console.error = original;
  }

  assert.ok(logged.some((line) => line.includes('terminating connection')));
});
