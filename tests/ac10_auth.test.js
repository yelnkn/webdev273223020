
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const authService = require('../services/authService');
const userRepository = require('../data/userRepository');
const db = require('../data/db');
const { OAuth2Client } = require('google-auth-library');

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

function mockGoogleToken(t, payload) {
  process.env.GOOGLE_CLIENT_ID = 'test-client-id';

  t.mock.method(
    OAuth2Client.prototype,
    'verifyIdToken',
    async () => ({
      getPayload: () => payload
    })
  );
}

// Local authentication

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

test('[AC-10] Sign in rejects accounts without a password hash', async (t) => {
  t.mock.method(userRepository, 'getUserByEmail', async () => ({
    id: 10,
    email: 'google-only@example.com',
    password_hash: null
  }));

  const user = await authService.authenticate('google-only@example.com', 'password123');

  assert.strictEqual(user, null);
});

// Local registration

test('[AC-10] A user can register with a new email and password', async () => {
  const result = await authService.register('newstudent@example.com', 'securepass123');

  assert.ok(result.user);
  assert.equal(result.user.email, 'newstudent@example.com');
  assert.equal(result.user.role, 'student');
  assert.equal(result.user.password_hash, undefined);

  const authenticated = await authService.authenticate(
    'newstudent@example.com',
    'securepass123'
  );

  assert.ok(authenticated);
  assert.equal(authenticated.email, 'newstudent@example.com');
});

test('[AC-10] Registration rejects an already registered email', async () => {
  const result = await authService.register('student@example.com', 'securepass123');

  assert.equal(result.error, 'EMAIL_ALREADY_REGISTERED');
});

test('[AC-10] Registration rejects passwords shorter than 8 characters', async () => {
  const result = await authService.register('shortpass@example.com', '1234567');

  assert.equal(result.error, 'INVALID_INPUT');
});

test('[AC-10] Registration rejects an empty email', async () => {
  const result = await authService.register('', 'securepass123');

  assert.equal(result.error, 'INVALID_INPUT');
});

test('[AC-10] Registration rejects an empty password', async () => {
  const result = await authService.register('empty@example.com', '');

  assert.equal(result.error, 'INVALID_INPUT');
});

test('[AC-10] Registration handles a duplicate detected during insertion', async (t) => {
  t.mock.method(userRepository, 'getUserByEmail', async () => null);
  t.mock.method(userRepository, 'createLocalUser', async () => null);

  const result = await authService.register('duplicate@example.com', 'securepass123');

  assert.equal(result.error, 'EMAIL_ALREADY_REGISTERED');
});

// Google token verification

test('[AC-10] Google authentication rejects missing configuration', async () => {
  const previous = process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_ID;

  try {
    await assert.rejects(
      authService.authenticateGoogle('fake-token'),
      /Google OAuth is not configured/
    );
  } finally {
    if (previous === undefined) {
      delete process.env.GOOGLE_CLIENT_ID;
    } else {
      process.env.GOOGLE_CLIENT_ID = previous;
    }
  }
});

test('[AC-10] Google authentication rejects a missing token payload', async (t) => {
  mockGoogleToken(t, null);

  await assert.rejects(
    authService.authenticateGoogle('fake-token'),
    /Google account email is not verified/
  );
});

test('[AC-10] Google authentication rejects a missing Google subject', async (t) => {
  mockGoogleToken(t, {
    email: 'test@example.com',
    email_verified: true
  });

  await assert.rejects(
    authService.authenticateGoogle('fake-token'),
    /Google account email is not verified/
  );
});

test('[AC-10] Google authentication rejects a missing email', async (t) => {
  mockGoogleToken(t, {
    sub: 'google-123',
    email_verified: true
  });

  await assert.rejects(
    authService.authenticateGoogle('fake-token'),
    /Google account email is not verified/
  );
});

test('[AC-10] Google authentication rejects an unverified email', async (t) => {
  mockGoogleToken(t, {
    sub: 'google-123',
    email: 'unverified@example.com',
    email_verified: false
  });

  await assert.rejects(
    authService.authenticateGoogle('fake-token'),
    /Google account email is not verified/
  );
});

// Google sign-in

test('[AC-10] Google authentication creates a new account', async (t) => {
  mockGoogleToken(t, {
    sub: 'google-new-user',
    email: 'GoogleNew@example.com',
    email_verified: true
  });

  t.mock.method(userRepository, 'getUserByGoogleSub', async () => null);
  t.mock.method(userRepository, 'getUserByEmail', async () => null);
  t.mock.method(userRepository, 'createGoogleUser', async (email, googleSub) => ({
    id: 20,
    email,
    role: 'student',
    google_sub: googleSub
  }));

  const result = await authService.authenticateGoogle('fake-token');

  assert.ok(result.user);
  assert.equal(result.user.email, 'googlenew@example.com');
  assert.equal(result.user.google_sub, 'google-new-user');
});

test('[AC-10] Google authentication recognizes an existing linked account', async (t) => {
  mockGoogleToken(t, {
    sub: 'google-existing',
    email: 'existing@example.com',
    email_verified: true
  });

  t.mock.method(userRepository, 'getUserByGoogleSub', async () => ({
    id: 21,
    email: 'existing@example.com',
    role: 'student',
    google_sub: 'google-existing',
    password_hash: 'secret-hash'
  }));

  const result = await authService.authenticateGoogle('fake-token');

  assert.ok(result.user);
  assert.equal(result.user.google_sub, 'google-existing');
  assert.equal(result.user.password_hash, undefined);
});

test('[AC-10] Google authentication requires linking for an existing local account', async (t) => {
  mockGoogleToken(t, {
    sub: 'google-local-user',
    email: 'student@example.com',
    email_verified: true
  });

  t.mock.method(userRepository, 'getUserByGoogleSub', async () => null);
  t.mock.method(userRepository, 'getUserByEmail', async () => ({
    id: 1,
    email: 'student@example.com',
    password_hash: 'existing-hash'
  }));

  const result = await authService.authenticateGoogle('fake-token');

  assert.equal(result.error, 'ACCOUNT_LINK_REQUIRED');
});

// Google account linking

test('[AC-10] Linking recognizes the same already-linked Google account', async (t) => {
  mockGoogleToken(t, {
    sub: 'google-same-user',
    email: 'student@example.com',
    email_verified: true
  });

  t.mock.method(userRepository, 'getUserByGoogleSub', async () => ({
    id: 1,
    email: 'student@example.com',
    role: 'student',
    google_sub: 'google-same-user',
    password_hash: 'secret-hash'
  }));

  const result = await authService.linkGoogleAccount(1, 'fake-token');

  assert.ok(result.user);
  assert.equal(result.user.google_sub, 'google-same-user');
  assert.equal(result.user.password_hash, undefined);
});

test('[AC-10] Linking rejects a Google account linked to another user', async (t) => {
  mockGoogleToken(t, {
    sub: 'google-owned',
    email: 'other@example.com',
    email_verified: true
  });

  t.mock.method(userRepository, 'getUserByGoogleSub', async () => ({
    id: 2,
    email: 'other@example.com',
    google_sub: 'google-owned'
  }));

  const result = await authService.linkGoogleAccount(1, 'fake-token');

  assert.equal(result.error, 'GOOGLE_ACCOUNT_ALREADY_LINKED');
});

test('[AC-10] Linking rejects a local account already linked elsewhere', async (t) => {
  mockGoogleToken(t, {
    sub: 'google-new-link',
    email: 'student@example.com',
    email_verified: true
  });

  t.mock.method(userRepository, 'getUserByGoogleSub', async () => null);
  t.mock.method(userRepository, 'linkGoogleAccount', async () => false);

  const result = await authService.linkGoogleAccount(1, 'fake-token');

  assert.equal(result.error, 'ACCOUNT_ALREADY_HAS_GOOGLE');
});

test('[AC-10] Linking reports failure when the linked account cannot be retrieved', async (t) => {
  mockGoogleToken(t, {
    sub: 'google-missing-user',
    email: 'student@example.com',
    email_verified: true
  });

  let lookupCount = 0;

  t.mock.method(userRepository, 'getUserByGoogleSub', async () => {
    lookupCount++;
    return lookupCount === 1 ? null : null;
  });

  t.mock.method(userRepository, 'linkGoogleAccount', async () => true);

  const result = await authService.linkGoogleAccount(1, 'fake-token');

  assert.equal(result.error, 'LINK_FAILED');
});

test('[AC-10] Google account linking succeeds for an existing local account', async (t) => {
  mockGoogleToken(t, {
    sub: 'google-link-success',
    email: 'student@example.com',
    email_verified: true
  });

  const linkedUser = {
    id: 1,
    email: 'student@example.com',
    role: 'student',
    google_sub: 'google-link-success',
    password_hash: 'secret-hash'
  };

  let lookupCount = 0;

  t.mock.method(userRepository, 'getUserByGoogleSub', async () => {
    lookupCount++;
    return lookupCount === 1 ? null : linkedUser;
  });

  t.mock.method(userRepository, 'linkGoogleAccount', async () => true);

  const result = await authService.linkGoogleAccount(1, 'fake-token');

  assert.ok(result.user);
  assert.equal(result.user.google_sub, 'google-link-success');
  assert.equal(result.user.password_hash, undefined);
});
