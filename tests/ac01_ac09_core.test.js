process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-core-session-secret';

// The original acceptance criteria AC-1 to AC-9 (AC-3, AC-7 and AC-8 are tested in
// staffService.test.js and staffRoutes.test.js) and the dashboard criterion AC-28.

const http = require('http');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const app = require('../app');
const db = require('../data/db');
const authService = require('../services/authService');
const bookingService = require('../services/bookingService');

let server;
let baseUrl;

async function query(sql, params = []) {
  const connection = await db.getDb();
  try {
    return (await connection.query(sql, params)).rows;
  } finally {
    connection.release();
  }
}

const hoursFromNow = (hours) => new Date(Date.now() + hours * 3600000).toISOString();

async function login(email, password = 'password123') {
  const res = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  assert.equal(res.status, 200);
  return res.headers.get('set-cookie').split(';')[0];
}

before(async () => {
  await db.initDb();
  await query('TRUNCATE TABLE bookings, workstations, labs, users RESTART IDENTITY CASCADE');
  await db.initDb();

  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      baseUrl = `http://localhost:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await db.pool.end();
});

test('[AC-1] registering stores the password only as a bcrypt hash in the database', async () => {
  const email = `ac1-${Date.now()}@example.com`;
  const result = await authService.register(email, 'a-long-password');
  assert.ok(result.user);

  const [row] = await query('SELECT password_hash FROM users WHERE email = $1', [email]);
  assert.notEqual(row.password_hash, 'a-long-password');
  assert.match(row.password_hash, /^\$2[aby]\$10\$/);
});

test('[AC-2] a signed-in student sees every laboratory and workstation from the database', async () => {
  const cookie = await login('student@example.com');
  const html = await (await fetch(`${baseUrl}/workstations`, { headers: { Cookie: cookie } })).text();

  const labs = await query('SELECT name FROM labs');
  assert.ok(labs.length >= 5);
  for (const lab of labs) assert.ok(html.includes(lab.name), lab.name);
});

test('[AC-4] a booking is saved with the right student, workstation and times', async () => {
  const [student] = await query('SELECT id FROM users WHERE email = $1', ['student@example.com']);
  const [workstation] = await query('SELECT id FROM workstations ORDER BY id LIMIT 1');
  const startTime = hoursFromNow(100);
  const endTime = hoursFromNow(101);

  const booking = await bookingService.createBooking({ userId: student.id, workstationId: workstation.id, startTime, endTime });

  const [row] = await query('SELECT * FROM bookings WHERE id = $1', [booking.id]);
  assert.equal(row.user_id, student.id);
  assert.equal(row.workstation_id, workstation.id);
  assert.equal(new Date(row.start_time).toISOString(), startTime);
  assert.equal(new Date(row.end_time).toISOString(), endTime);
});

test('[AC-5] cancelling a booking removes it from the database', async () => {
  const [student] = await query('SELECT id FROM users WHERE email = $1', ['student@example.com']);
  const [workstation] = await query('SELECT id FROM workstations ORDER BY id LIMIT 1');
  const booking = await bookingService.createBooking({
    userId: student.id, workstationId: workstation.id, startTime: hoursFromNow(110), endTime: hoursFromNow(111)
  });

  await bookingService.cancelBooking({ bookingId: booking.id, userId: student.id });

  assert.equal((await query('SELECT 1 FROM bookings WHERE id = $1', [booking.id])).length, 0);
});

test('[AC-6] a booking that overlaps another on the same workstation is refused', async () => {
  const [student] = await query('SELECT id FROM users WHERE email = $1', ['student@example.com']);
  const [workstation] = await query('SELECT id FROM workstations ORDER BY id LIMIT 1');
  await bookingService.createBooking({
    userId: student.id, workstationId: workstation.id, startTime: hoursFromNow(120), endTime: hoursFromNow(122)
  });

  await assert.rejects(
    bookingService.createBooking({
      userId: student.id, workstationId: workstation.id, startTime: hoursFromNow(121), endTime: hoursFromNow(123)
    }),
    { code: 'CONFLICT' }
  );
});

test('[AC-9] a visitor who is not signed in cannot reach the workstation list or its API', async () => {
  const page = await fetch(`${baseUrl}/workstations`, { redirect: 'manual' });
  assert.equal(page.status, 302);
  assert.equal(page.headers.get('location'), '/login');

  assert.equal((await fetch(`${baseUrl}/workstations/availability`)).status, 401);
});

test('[AC-28] the dashboard has the booking form, cancel action and loading, empty and error messages', async () => {
  const cookie = await login('student@example.com');
  const html = await (await fetch(`${baseUrl}/workstations`, { headers: { Cookie: cookie } })).text();

  for (const piece of [
    'id="bookingForm"',
    'Confirm booking',
    'Cancel booking',
    'Loading your bookings...',
    'You have no bookings yet.',
    'Unable to load your bookings. Please try again.'
  ]) {
    assert.ok(html.includes(piece), piece);
  }
  // Students do not get the staff panel.
  assert.ok(!html.includes('Staff: your laboratories'));
});

test('[AC-7] the dashboard shows the staff panel to staff only', async () => {
  const cookie = await login('staff@example.com');
  const html = await (await fetch(`${baseUrl}/workstations`, { headers: { Cookie: cookie } })).text();

  assert.ok(html.includes('Staff: your laboratories'));
  assert.ok(html.includes('id="addLabForm"'));
  assert.ok(html.includes('Loading bookings in your laboratories...'));
});
