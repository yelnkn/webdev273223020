// Shared set-up for the Exercise 5 regression tests (tests/review_r*.test.js):
// a clean test database, the app on a free port, and a way to sign in.

const http = require('http');
const assert = require('node:assert/strict');

async function startApp() {
  const db = require('../data/db');
  const app = require('../app');

  await db.initDb();
  const connection = await db.getDb();
  try {
    await connection.query('TRUNCATE TABLE bookings, workstations, labs, users RESTART IDENTITY CASCADE');
  } finally {
    connection.release();
  }
  await db.initDb();

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const baseUrl = `http://localhost:${server.address().port}`;

  async function stop() {
    await new Promise((resolve) => server.close(resolve));
    await db.pool.end();
  }

  return { db, baseUrl, stop };
}

async function signIn(baseUrl, email, password = 'password123') {
  const res = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  assert.equal(res.status, 200, `sign-in as ${email}`);
  return res.headers.get('set-cookie').split(';')[0];
}

async function register(baseUrl, email, password = 'password123') {
  return fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, password }).toString(),
    redirect: 'manual'
  });
}

const hoursFromNow = (hours) => new Date(Date.now() + hours * 3600000).toISOString();

module.exports = { startApp, signIn, register, hoursFromNow };
