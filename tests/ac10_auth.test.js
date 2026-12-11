
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const authService = require('../services/authService');
const db = require('../data/db');

before(async () => {
  await db.initDb();

  const connection = await db.getDb();

  try {
    await connection.query(
      'TRUNCATE TABLE bookings, workstations, labs, users RESTART IDENTITY CASCADE'
    );
  } finally {
    connection.release();
  }

  await db.initDb();
});

after(async () => {
  await db.pool.end();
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
