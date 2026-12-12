
const bcrypt = require('bcrypt');
const { OAuth2Client } = require('google-auth-library');
const userRepository = require('../data/userRepository');

const googleClient = new OAuth2Client();

async function authenticate(email, password) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await userRepository.getUserByEmail(normalizedEmail);

  if (!user || !user.password_hash) return null;

  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) return null;

  const { password_hash, ...userWithoutPassword } = user;
  return userWithoutPassword;
}

async function register(email, password) {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail || !password || password.length < 8) {
    return { error: 'INVALID_INPUT' };
  }

  const existingUser = await userRepository.getUserByEmail(normalizedEmail);

  if (existingUser) {
    return { error: 'EMAIL_ALREADY_REGISTERED' };
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await userRepository.createLocalUser(
    normalizedEmail,
    passwordHash
  );

  if (!user) {
    return { error: 'EMAIL_ALREADY_REGISTERED' };
  }

  return { user };
}

async function verifyGoogleToken(idToken) {
  if (!process.env.GOOGLE_CLIENT_ID) {
    throw new Error('Google OAuth is not configured');
  }

  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID
  });

  const payload = ticket.getPayload();

  if (
    !payload ||
    !payload.sub ||
    !payload.email ||
    payload.email_verified !== true
  ) {
    throw new Error('Google account email is not verified');
  }

  return {
    googleSub: payload.sub,
    email: payload.email.trim().toLowerCase()
  };
}

async function authenticateGoogle(idToken) {
  const { googleSub, email } = await verifyGoogleToken(idToken);

  const linkedUser = await userRepository.getUserByGoogleSub(googleSub);

  if (linkedUser) {
    const { password_hash, ...userWithoutPassword } = linkedUser;
    return { user: userWithoutPassword };
  }

  const existingUser = await userRepository.getUserByEmail(email);

  if (existingUser) {
    return { error: 'ACCOUNT_LINK_REQUIRED' };
  }

  const user = await userRepository.createGoogleUser(email, googleSub);

  return { user };
}

async function linkGoogleAccount(userId, idToken) {
  const { googleSub } = await verifyGoogleToken(idToken);

  const existingGoogleUser = await userRepository.getUserByGoogleSub(googleSub);

  if (existingGoogleUser) {
    if (existingGoogleUser.id !== userId) {
      return { error: 'GOOGLE_ACCOUNT_ALREADY_LINKED' };
    }

    const { password_hash, ...userWithoutPassword } = existingGoogleUser;
    return { user: userWithoutPassword };
  }

  const linked = await userRepository.linkGoogleAccount(userId, googleSub);

  if (!linked) {
    return { error: 'ACCOUNT_ALREADY_HAS_GOOGLE' };
  }

  const user = await userRepository.getUserByGoogleSub(googleSub);

  if (!user) {
    return { error: 'LINK_FAILED' };
  }

  const { password_hash, ...userWithoutPassword } = user;
  return { user: userWithoutPassword };
}

module.exports = {
  authenticate,
  register,
  authenticateGoogle,
  linkGoogleAccount
};
