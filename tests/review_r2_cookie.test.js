process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-review-r2-secret';

// Review finding R2: the session cookie must be HttpOnly and SameSite, Secure in production,
// and the app must trust Render's proxy so that it knows the request came over HTTPS.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { startApp } = require('./reviewHelpers');

let app;

before(async () => {
  app = await startApp();
});

after(async () => {
  await app.stop();
});

test('[R2] the session cookie is HttpOnly and SameSite=Lax', async () => {
  const res = await fetch(`${app.baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@example.com', password: 'password123' })
  });
  assert.equal(res.status, 200);

  const cookie = res.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
});

test('[R2] in production the cookie is Secure and the proxy is trusted', () => {
  const { sessionCookie, trustProxy } = require('../lib/sessionConfig');

  assert.equal(sessionCookie({ NODE_ENV: 'production' }).secure, true);
  assert.equal(trustProxy({ NODE_ENV: 'production' }), 1);

  // Locally and in tests there is no HTTPS, so Secure would stop the cookie being sent.
  assert.equal(sessionCookie({ NODE_ENV: 'test' }).secure, false);
  assert.equal(trustProxy({ NODE_ENV: 'development' }), false);
  assert.equal(sessionCookie({}).httpOnly, true);
  assert.equal(sessionCookie({}).sameSite, 'lax');
});
