process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-review-r1-secret';

// Review finding R1: "All bookings" must not show one student another student's e-mail.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { startApp, signIn, register, hoursFromNow } = require('./reviewHelpers');

const OTHER = 'r1-other-student@example.com';

let app;
let studentCookie;
let otherCookie;

async function book(cookie, workstationId, hours) {
  const res = await fetch(`${app.baseUrl}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ workstationId, startAt: hoursFromNow(hours), endAt: hoursFromNow(hours + 1) })
  });
  assert.equal(res.status, 201);
}

before(async () => {
  app = await startApp();
  studentCookie = await signIn(app.baseUrl, 'student@example.com');
  assert.equal((await register(app.baseUrl, OTHER)).status, 302);
  otherCookie = await signIn(app.baseUrl, OTHER);

  await book(studentCookie, 1, 40);
  await book(otherCookie, 2, 40);
});

after(async () => {
  await app.stop();
});

test('[R1] a student sees no other user\'s e-mail address in All bookings', async () => {
  const res = await fetch(`${app.baseUrl}/bookings/all`, { headers: { Cookie: otherCookie } });
  assert.equal(res.status, 200);

  const text = await res.text();
  assert.ok(!text.includes('"student@example.com"'), 'the other student\'s e-mail is not in the answer');

  const bookings = JSON.parse(text);
  assert.ok(bookings.some((b) => b.booked_by === 'Another student'));
  assert.ok(bookings.some((b) => b.booked_by === 'You'));
  assert.ok(bookings.every((b) => !('user_id' in b)), 'no user ids either');
});

test('[R1] each student still sees which bookings are their own', async () => {
  const bookings = await (await fetch(`${app.baseUrl}/bookings/all`, { headers: { Cookie: studentCookie } })).json();
  const mine = bookings.filter((b) => b.booked_by === 'You');
  assert.equal(mine.length, 1);
  assert.equal(mine[0].workstation_name, 'Workstation 1');
  assert.ok(!JSON.stringify(bookings).includes(OTHER));
});

test('[R1] staff still see who booked their own laboratories, in the staff view', async () => {
  const staffCookie = await signIn(app.baseUrl, 'staff@example.com');
  const bookings = await (await fetch(`${app.baseUrl}/staff/bookings`, { headers: { Cookie: staffCookie } })).json();
  assert.ok(bookings.some((b) => b.booked_by === 'student@example.com'));
});
