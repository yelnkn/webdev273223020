const path = require('path');
const os = require('os');
const fs = require('fs');
const http = require('http');

const tempDbPath = path.join(os.tmpdir(), `test-db-ws-${Date.now()}-${Math.random().toString(36).substring(7)}.sqlite`);
process.env.DB_PATH = tempDbPath;
process.env.SESSION_SECRET = 'test-session-secret-ws';

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const app = require('../app');
const { initDb } = require('../data/db');

let server;
let baseUrl;

before(async () => {
  await initDb();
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
  await new Promise((resolve) => {
    server.close(resolve);
  });
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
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
  // Login first
  const loginRes = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@example.com', password: 'password123' })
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
