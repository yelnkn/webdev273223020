process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-review-r6-secret';

// Review finding R6: an unexpected error must not send its own message to the browser.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const bookingService = require('../services/bookingService');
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

async function withBrokenService(name, run) {
  const original = bookingService[name];
  bookingService[name] = async () => {
    throw new Error('relation "bookings" password=hunter2 internal detail');
  };
  try {
    return await run();
  } finally {
    bookingService[name] = original;
  }
}

test('[R6] an unexpected error while booking returns a fixed 500 message, not its own text', async () => {
  const res = await withBrokenService('createBooking', () => fetch(`${app.baseUrl}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ workstationId: 1, startAt: hoursFromNow(5), endAt: hoursFromNow(6) })
  }));

  assert.equal(res.status, 500);
  const body = await res.text();
  assert.ok(!body.includes('hunter2'), body);
  assert.ok(!body.includes('relation'), body);
  assert.deepEqual(JSON.parse(body), { error: 'Internal Server Error' });
});

test('[R6] an unexpected error while cancelling returns a fixed 500 message, not its own text', async () => {
  const res = await withBrokenService('cancelBooking', () => fetch(`${app.baseUrl}/bookings/1`, {
    method: 'DELETE',
    headers: { Cookie: cookie }
  }));

  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: 'Internal Server Error' });
});

test('[R6] expected errors still explain themselves', async () => {
  const res = await fetch(`${app.baseUrl}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ workstationId: 1, startAt: 'tomorrow', endAt: hoursFromNow(6) })
  });

  assert.equal(res.status, 400);
  assert.ok((await res.json()).error.length > 0);
});
