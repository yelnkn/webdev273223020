process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-review-r5-secret';

// Review finding R5: sign-in and registration must not allow unlimited attempts.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { startApp, register } = require('./reviewHelpers');

let app;

function login(email, password, form = false) {
  return fetch(`${app.baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
    body: form ? new URLSearchParams({ email, password }).toString() : JSON.stringify({ email, password }),
    redirect: 'manual'
  });
}

before(async () => {
  app = await startApp();
});

after(async () => {
  await app.stop();
});

test('[R5] after 5 wrong passwords for one account, even the right password is refused with 429', async () => {
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await login('student@example.com', `wrong-${i}`)).status, 401);
  }
  const res = await login('student@example.com', 'password123');
  assert.equal(res.status, 429);
  assert.match((await res.json()).message, /Too many sign-in attempts/);

  const form = await login('student@example.com', 'password123', true);
  assert.equal(form.status, 429);
  assert.match(await form.text(), /Too many sign-in attempts/);
});

test('[R5] one locked account does not lock other accounts', async () => {
  assert.equal((await login('staff@example.com', 'password123')).status, 200);
});

test('[R5] at most 10 registrations per address per hour, then 429', async () => {
  for (let i = 0; i < 10; i += 1) {
    assert.equal((await register(app.baseUrl, `r5-user-${i}@example.com`)).status, 302);
  }
  const res = await register(app.baseUrl, 'r5-user-10@example.com');
  assert.equal(res.status, 429);
  assert.match(await res.text(), /Too many/);
});

test('[R5] the limiter forgets attempts older than its window', () => {
  const { createAttemptLimiter } = require('../lib/attemptLimiter');
  let time = 0;
  const limiter = createAttemptLimiter({ max: 2, windowMs: 1000, now: () => time });

  limiter.record('k');
  limiter.record('k');
  assert.ok(limiter.retryAfterMs('k') > 0);

  time = 1001;
  assert.equal(limiter.retryAfterMs('k'), 0);

  limiter.record('k');
  limiter.record('k');
  limiter.clear('k');
  assert.equal(limiter.retryAfterMs('k'), 0);
});
