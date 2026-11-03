const path = require('path');
const os = require('os');
const fs = require('fs');

const tempDbPath = path.join(os.tmpdir(), `test-db-${Date.now()}-${Math.random().toString(36).substring(7)}.sqlite`);
process.env.DB_PATH = tempDbPath;
process.env.SESSION_SECRET = 'test-session-secret';

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const authService = require('../services/authService');
const { initDb } = require('../data/db');

before(async () => {
  await initDb();
});

after(() => {
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
});

test('[AC-10] A user can sign in using a seeded email address and password', async () => {
  const user = await authService.authenticate('student@example.com', 'password123');
  assert.strictEqual(user.email, 'student@example.com');
  assert.strictEqual(user.role, 'student');
  assert.ok(!user.password_hash, 'Password hash should not be returned');
});

test('[AC-10] Sign in fails with wrong password', async () => {
  const user = await authService.authenticate('student@example.com', 'wrongpassword');
  assert.strictEqual(user, null);
});

test('[AC-10] Sign in fails with unknown email address', async () => {
  const user = await authService.authenticate('unknown@example.com', 'password123');
  assert.strictEqual(user, null);
});
