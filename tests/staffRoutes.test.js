process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-staff-session-secret';

const http = require('http');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const app = require('../app');
const db = require('../data/db');

let server;
let baseUrl;
let staffCookie;
let studentCookie;
let mainLabId;

async function login(email) {
  const res = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'password123' })
  });
  assert.equal(res.status, 200);
  return res.headers.get('set-cookie').split(';')[0];
}

function call(method, path, { cookie, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  return fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

const unique = (label) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const hoursFromNow = (hours) => new Date(Date.now() + hours * 3600000).toISOString();

before(async () => {
  await db.initDb();
  const connection = await db.getDb();
  try {
    await connection.query('TRUNCATE TABLE bookings, workstations, labs, users RESTART IDENTITY CASCADE');
  } finally {
    connection.release();
  }
  await db.initDb();

  const connection2 = await db.getDb();
  try {
    mainLabId = (await connection2.query('SELECT id FROM labs WHERE name = $1', ['Main Computer Lab'])).rows[0].id;
  } finally {
    connection2.release();
  }

  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      baseUrl = `http://localhost:${server.address().port}`;
      resolve();
    });
  });

  staffCookie = await login('staff@example.com');
  studentCookie = await login('student@example.com');
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await db.pool.end();
});

// ---- AC-7 --------------------------------------------------------------------------

test('[AC-7] POST /labs as staff returns 201 with the new laboratory', async () => {
  const name = unique('Physics Lab');
  const res = await call('POST', '/labs', { cookie: staffCookie, body: { name } });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).name, name);
});

test('[AC-7] POST /labs/:labId/workstations as staff returns 201', async () => {
  const name = unique('Workstation');
  const res = await call('POST', `/labs/${mainLabId}/workstations`, { cookie: staffCookie, body: { name } });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).lab_id, mainLabId);
});

test('[AC-7] invalid names and laboratory IDs return 400, an unknown lab 404', async () => {
  assert.equal((await call('POST', '/labs', { cookie: staffCookie, body: { name: '' } })).status, 400);
  assert.equal((await call('POST', '/labs', { cookie: staffCookie })).status, 400);
  assert.equal((await call('POST', '/labs/abc/workstations', { cookie: staffCookie, body: { name: 'W' } })).status, 400);
  assert.equal((await call('POST', '/labs/1/workstations', { cookie: staffCookie })).status, 400);
  assert.equal((await call('POST', '/labs/999999/workstations', { cookie: staffCookie, body: { name: 'W' } })).status, 404);
});

test('[AC-37] a student gets 403 and a visitor 401 on every staff endpoint', async () => {
  assert.equal((await call('POST', '/labs', { cookie: studentCookie, body: { name: 'Nope' } })).status, 403);
  assert.equal((await call('POST', `/labs/${mainLabId}/workstations`, { cookie: studentCookie, body: { name: 'Nope' } })).status, 403);
  assert.equal((await call('GET', '/staff/labs', { cookie: studentCookie })).status, 403);
  assert.equal((await call('GET', '/staff/bookings', { cookie: studentCookie })).status, 403);

  assert.equal((await call('POST', '/labs', { body: { name: 'Nope' } })).status, 401);
  assert.equal((await call('POST', `/labs/${mainLabId}/workstations`, { body: { name: 'Nope' } })).status, 401);
  assert.equal((await call('GET', '/staff/labs')).status, 401);
  assert.equal((await call('GET', '/staff/bookings')).status, 401);
});

test('[AC-38] a duplicate laboratory or workstation returns 409', async () => {
  assert.equal((await call('POST', '/labs', { cookie: staffCookie, body: { name: 'Main Computer Lab' } })).status, 409);
  assert.equal(
    (await call('POST', `/labs/${mainLabId}/workstations`, { cookie: staffCookie, body: { name: 'Workstation 1' } })).status,
    409
  );
});

// ---- AC-8 --------------------------------------------------------------------------

test('[AC-8] GET /staff/bookings shows bookings in the staff member\'s labs with who booked', async () => {
  const labs = await (await call('GET', '/staff/labs', { cookie: staffCookie })).json();
  assert.ok(labs.some((lab) => lab.name === 'Main Computer Lab'));

  const page = await (await fetch(`${baseUrl}/workstations`, { headers: { Cookie: studentCookie } })).text();
  assert.ok(page.includes('Main Computer Lab'));

  const availability = await (await call('GET', `/workstations/availability?start=${encodeURIComponent(hoursFromNow(30))}&end=${encodeURIComponent(hoursFromNow(31))}`, { cookie: studentCookie })).json();
  const workstation = availability.find((w) => w.lab_name === 'Main Computer Lab');

  const booked = await call('POST', '/bookings', {
    cookie: studentCookie,
    body: { workstationId: workstation.id, startAt: hoursFromNow(30), endAt: hoursFromNow(31) }
  });
  assert.equal(booked.status, 201);

  const res = await call('GET', '/staff/bookings', { cookie: staffCookie });
  assert.equal(res.status, 200);
  const bookings = await res.json();
  assert.ok(bookings.some((b) => b.lab_name === 'Main Computer Lab' && b.booked_by === 'student@example.com'));
});

// ---- AC-3 --------------------------------------------------------------------------

test('[AC-3] GET /workstations/availability marks a booked workstation as not available', async () => {
  const start = hoursFromNow(30);
  const end = hoursFromNow(31);
  const res = await call('GET', `/workstations/availability?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, { cookie: studentCookie });
  assert.equal(res.status, 200);

  const rows = await res.json();
  assert.ok(rows.some((w) => w.lab_name === 'Main Computer Lab' && w.available === false));
  assert.ok(rows.some((w) => w.available === true));
});

test('[AC-3] availability needs a session and a valid period', async () => {
  assert.equal((await call('GET', '/workstations/availability?start=x&end=y')).status, 401);
  assert.equal((await call('GET', '/workstations/availability?start=x&end=y', { cookie: studentCookie })).status, 400);
  assert.equal((await call('GET', '/workstations/availability', { cookie: studentCookie })).status, 400);
});
