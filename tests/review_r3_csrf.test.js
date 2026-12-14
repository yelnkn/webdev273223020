process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-review-r3-secret';

// Review finding R3: a page on another site must not be able to make a signed-in user's
// browser change anything here (cross-site request forgery).

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { startApp, signIn, hoursFromNow } = require('./reviewHelpers');

let app;
let cookie;

before(async () => {
  app = await startApp();
  cookie = await signIn(app.baseUrl, 'student@example.com');
});

after(async () => {
  await app.stop();
});

function book(headers, hours) {
  return fetch(`${app.baseUrl}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie, ...headers },
    body: JSON.stringify({ workstationId: 2, startAt: hoursFromNow(hours), endAt: hoursFromNow(hours + 1) })
  });
}

async function myBookingCount() {
  const res = await fetch(`${app.baseUrl}/bookings`, { headers: { Cookie: cookie } });
  return (await res.json()).length;
}

test('[R3] a booking sent from another site (Origin header) is refused with 403', async () => {
  const before = await myBookingCount();
  const res = await book({ Origin: 'https://evil.example' }, 30);

  assert.equal(res.status, 403);
  assert.equal(await myBookingCount(), before, 'nothing was booked');
});

test('[R3] a request the browser marks as cross-site is refused even without an Origin header', async () => {
  const res = await book({ 'Sec-Fetch-Site': 'cross-site' }, 32);
  assert.equal(res.status, 403);
});

test('[R3] a cross-site form post to sign out is refused', async () => {
  const res = await fetch(`${app.baseUrl}/logout`, {
    method: 'POST',
    headers: { Cookie: cookie, Origin: 'https://evil.example', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: ''
  });
  assert.equal(res.status, 403);
});

test('[R3] the app\'s own pages still work: same-origin requests and requests without an Origin', async () => {
  assert.equal((await book({ Origin: app.baseUrl, 'Sec-Fetch-Site': 'same-origin' }, 34)).status, 201);
  assert.equal((await book({}, 36)).status, 201);
});
