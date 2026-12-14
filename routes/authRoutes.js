
const express = require('express');
const { createAttemptLimiter } = require('../lib/attemptLimiter');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const router = express.Router();
const authService = require('../services/authService');

function getGoogleClient() {
  if (
    !process.env.GOOGLE_CLIENT_ID ||
    !process.env.GOOGLE_CLIENT_SECRET ||
    !process.env.GOOGLE_REDIRECT_URI
  ) {
    throw new Error('Google OAuth environment variables are missing');
  }

  return new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
}

function renderLoginPage(message = '') {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#14263d">
  <title>Sign In | CampusLab</title>

  <style>
    :root {
      --text-xs: 0.75rem;
      --text-sm: 0.8125rem;
      --text-base: 0.875rem;
      --text-md: 1rem;
      --text-lg: 1.25rem;
      --text-xl: 1.625rem;
      --text-2xl: 2rem;
      --text-3xl: 2.5rem;
      --text-display: clamp(2.5rem, 5vw, 3.8rem);
      --space-0: 2px;
      --space-1: 4px;
      --space-2: 8px;
      --space-3: 12px;
      --space-4: 16px;
      --space-5: 20px;
      --space-6: 24px;
      --space-8: 32px;
      --space-10: 40px;
      --space-12: 48px;
      --space-16: 64px;
      --navy: #14263d;
      --navy-light: #203b59;
      --teal: #217770;
      --teal-dark: #1d6c65;
      --background: #f3f5f7;
      --surface: #ffffff;
      --text: #202c3b;
      --muted: #556070;
      --border: #e1e6eb;
      --danger: #b84242;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      min-height: 100vh;
      background: var(--background);
      color: var(--text);
      font-family: Inter, "Segoe UI", Arial, sans-serif;
      line-height: 1.6;
    }

    .topbar {
      height: 76px;
      padding: 0 7%;
      display: flex;
      align-items: center;
      background: var(--navy);
      color: white;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      color: white;
      text-decoration: none;
      font-size: var(--text-lg);
      font-weight: 700;
      letter-spacing: -0.4px;
    }

    .brand-mark {
      width: 38px;
      height: 38px;
      display: grid;
      place-items: center;
      background: var(--teal);
      border-radius: 10px;
    }

    .brand-mark svg {
      width: 23px;
      height: 23px;
    }

    main {
      width: min(1120px, calc(100% - 40px));
      min-height: calc(100vh - 76px);
      margin: 0 auto;
      padding: var(--space-16) 0;
      display: grid;
      grid-template-columns: 1.1fr 0.9fr;
      align-items: center;
      gap: var(--space-16);
    }

    .intro {
      max-width: 520px;
    }

    .eyebrow {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      margin-bottom: var(--space-5);
      color: var(--teal-dark);
      font-size: var(--text-xs);
      font-weight: 700;
      letter-spacing: 1.5px;
      text-transform: uppercase;
    }

    .eyebrow::before {
      content: "";
      width: 25px;
      height: 2px;
      background: var(--teal);
    }

    h1 {
      margin: 0 0 var(--space-4);
      color: var(--navy);
      font-family: Georgia, "Times New Roman", serif;
      font-size: var(--text-display);
      font-weight: 500;
      line-height: 1.12;
      letter-spacing: -1.5px;
    }

    .intro-text {
      max-width: 440px;
      color: var(--muted);
      font-size: var(--text-md);
    }

    .illustration {
      margin-top: var(--space-10);
      padding: var(--space-6);
      min-height: 190px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-4);
      background: #e7eef0;
      border: 1px solid #dce5e7;
      border-radius: 16px;
    }

    .book {
      width: 95px;
      height: 112px;
      padding: var(--space-3);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: #dce9e5;
      border-left: 6px solid var(--teal);
      border-radius: 4px 9px 9px 4px;
      box-shadow: 0 5px 12px rgb(20 38 61 / 10%);
    }

    .book span {
      display: block;
      height: 4px;
      width: 75%;
      background: #8eaaa3;
      border-radius: 4px;
    }

    .book span:last-child {
      width: 48%;
    }

    .monitor {
      width: 175px;
      text-align: center;
    }

    .monitor-screen {
      height: 105px;
      padding: var(--space-3);
      background: var(--navy);
      border: 5px solid #304a63;
      border-radius: 9px;
    }

    .screen-line {
      height: 7px;
      margin: var(--space-2) 0;
      background: #7894a7;
      border-radius: 4px;
    }

    .screen-line.short {
      width: 60%;
      background: #62b5a7;
    }

    .monitor-stand {
      width: 48px;
      height: 10px;
      margin: 0 auto;
      background: #8799a6;
    }

    .monitor-base {
      width: 75px;
      height: 5px;
      margin: 0 auto;
      background: #8799a6;
      border-radius: 5px;
    }

    .feature-list {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-4);
      margin-top: var(--space-6);
    }

    .feature {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      color: #536274;
      font-size: var(--text-base);
    }

    .feature-icon {
      width: 25px;
      height: 25px;
      flex: 0 0 25px;
      display: grid;
      place-items: center;
      color: var(--teal-dark);
      background: #e0efeb;
      border-radius: 7px;
      font-weight: 700;
    }

    .login-card {
      width: 100%;
      max-width: 430px;
      justify-self: end;
      padding: var(--space-10);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      box-shadow: 0 14px 40px rgb(20 38 61 / 7%);
    }

    .card-heading {
      margin: 0;
      color: var(--navy);
      font-family: Georgia, "Times New Roman", serif;
      font-size: var(--text-xl);
      font-weight: 500;
    }

    .card-description {
      margin: var(--space-2) 0 var(--space-6);
      color: var(--muted);
      font-size: var(--text-base);
    }

    .error-message {
      margin-bottom: var(--space-5);
      padding: var(--space-3) var(--space-3);
      color: var(--danger);
      background: #fff0f0;
      border: 1px solid #f1d0d0;
      border-radius: 8px;
      font-size: var(--text-base);
    }

    label {
      display: block;
      margin: var(--space-4) 0 var(--space-2);
      color: var(--text);
      font-size: var(--text-base);
      font-weight: 650;
    }

    input {
      width: 100%;
      min-height: 49px;
      padding: var(--space-3) var(--space-3);
      color: var(--text);
      background: #fbfcfd;
      border: 1px solid #d8e0e7;
      border-radius: 8px;
      font: inherit;
      transition: border-color 0.2s, box-shadow 0.2s;
    }

    input:focus {
      /* No "outline: none": the gold :focus-visible outline must show on fields too. */
      border-color: var(--teal);
      box-shadow: 0 0 0 3px rgb(39 135 126 / 13%);
    }

    button {
      width: 100%;
      min-height: 50px;
      margin-top: var(--space-6);
      color: white;
      background: var(--teal);
      border: none;
      border-radius: 8px;
      font: inherit;
      font-weight: 650;
      cursor: pointer;
      transition: background 0.2s, transform 0.2s;
    }

    button:hover {
      background: var(--teal-dark);
      transform: translateY(-1px);
    }

    button:focus-visible {
      outline: 3px solid #d4a84e;
      outline-offset: 3px;
    }

    .card-footer {
      margin: var(--space-5) 0 0;
      padding-top: var(--space-4);
      color: var(--muted);
      border-top: 1px solid var(--border);
      font-size: var(--text-sm);
      text-align: center;
    }

    @media (max-width: 800px) {
      main {
        grid-template-columns: 1fr;
        gap: var(--space-10);
        padding: var(--space-12) 0;
      }

      .intro {
        max-width: 600px;
        margin: 0 auto;
      }

      .login-card {
        max-width: 520px;
        justify-self: center;
      }

      .illustration {
        margin-top: var(--space-6);
      }
    }

    @media (max-width: 480px) {
      .topbar {
        height: 65px;
        padding: 0 var(--space-5);
      }

      main {
        width: min(100% - 28px, 520px);
        padding: var(--space-8) 0;
      }

      h1 {
        font-size: var(--text-3xl);
      }

      .login-card {
        padding: var(--space-6) var(--space-5);
      }

      .feature-list {
        grid-template-columns: 1fr;
      }

      .illustration {
        min-height: 150px;
        padding: var(--space-4);
        gap: var(--space-3);
      }

      .book {
        width: 70px;
        height: 95px;
      }

      .monitor {
        width: 145px;
      }

      .monitor-screen {
        height: 90px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      *,
      *::before,
      *::after {
        scroll-behavior: auto !important;
        transition-duration: 0.01ms !important;
        animation-duration: 0.01ms !important;
      }
    }

    :focus-visible {
      outline: 3px solid #d4a84e;
      outline-offset: 3px;
    }
  </style>
</head>

<body>
  <header class="topbar">
    <a class="brand" href="/login" aria-label="CampusLab home">
      <span class="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="white"
             stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 5.5c3.5-1.2 6.5-.5 9 1.5v13c-2.5-2-5.5-2.7-9-1.5z"/>
          <path d="M21 5.5c-3.5-1.2-6.5-.5-9 1.5v13c2.5-2 5.5-2.7 9-1.5z"/>
        </svg>
      </span>
      CampusLab
    </a>
  </header>

  <main>
    <section class="intro">
      <div class="eyebrow">Your academic workspace</div>
      <h1>Make room for your next great idea.</h1>
      <p class="intro-text">
        A simpler way to discover university laboratories,
        find available workstations and organise your study time.
      </p>

      <div class="illustration" aria-hidden="true">
        <div class="book">
          <span></span><span></span><span></span>
          <span></span><span></span>
        </div>

        <div class="monitor">
          <div class="monitor-screen">
            <div class="screen-line"></div>
            <div class="screen-line short"></div>
            <div class="screen-line"></div>
            <div class="screen-line short"></div>
          </div>
          <div class="monitor-stand"></div>
          <div class="monitor-base"></div>
        </div>

        <div class="book">
          <span></span><span></span><span></span>
          <span></span><span></span>
        </div>
      </div>

      <div class="feature-list">
        <div class="feature">
          <span class="feature-icon">✓</span>
          <span>Find available workstations</span>
        </div>
        <div class="feature">
          <span class="feature-icon">✓</span>
          <span>Manage your bookings</span>
        </div>
        <div class="feature">
          <span class="feature-icon">✓</span>
          <span>Plan your study sessions</span>
        </div>
        <div class="feature">
          <span class="feature-icon">✓</span>
          <span>Access your campus workspace</span>
        </div>
      </div>
    </section>

    <section class="login-card">
      <h2 class="card-heading">Welcome back</h2>
      <p class="card-description">
        Sign in with your university account to continue.
      </p>

      ${message ? `<div class="error-message" role="alert">${message}</div>` : ''}

      <form action="/login" method="POST">
        <label for="email">University email</label>
        <input
          type="email"
          id="email"
          name="email"
          placeholder="student@example.com"
          autocomplete="username"
          required
        >

        <label for="password">Password</label>
        <input
          type="password"
          id="password"
          name="password"
          placeholder="Enter your password"
          autocomplete="current-password"
          required
        >

        <button type="submit">Sign in to CampusLab</button>
           </form>

      <div style="text-align: center; margin: 20px 0;">
        <span style="color: #556070;">OR</span>
      </div>

      <a
        href="/auth/google"
        style="
          display: block;
          text-align: center;
          padding: 12px;
          border: 1px solid #e1e6eb;
          border-radius: 6px;
          color: #202c3b;
          background: #ffffff;
          text-decoration: none;
          font-weight: 600;
        "
      >
        Continue with Google

        </a>

      <p style="text-align: center; margin-top: 20px; color: #556070;">
        Don't have an account?
        <a href="/register" style="color: #27877e; font-weight: 600;">
          Create an account
        </a>
      </p>

      <p class="card-footer">
        University Laboratory Booking System
      </p>
    </section>
  </main>
</body>
</html>`;
}


function renderRegisterPage(message = '') {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Create Account | CampusLab</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #f3f5f7;
      font-family: Arial, sans-serif;
      color: #202c3b;
    }
    .card {
      width: min(380px, calc(100% - 40px));
      padding: var(--space-8);
      background: white;
      border-radius: 12px;
      box-shadow: 0 5px 20px rgb(20 38 61 / 8%);
    }
    h1 { color: #14263d; }
    label { display: block; margin-top: var(--space-4); }
    input {
      box-sizing: border-box;
      width: 100%;
      padding: var(--space-3);
      margin-top: var(--space-2);
      border: 1px solid #e1e6eb;
      border-radius: 6px;
    }
    button {
      width: 100%;
      padding: var(--space-3);
      margin-top: var(--space-6);
      border: none;
      border-radius: 6px;
      background: #27877e;
      color: white;
      font-weight: bold;
      cursor: pointer;
    }
    .message { color: #b84242; }
    a { color: #27877e; }

    :focus-visible {
      outline: 3px solid #d4a84e;
      outline-offset: 3px;
    }
  </style>
</head>
<body>
  <main class="card">
    <h1>Create your account</h1>
    <p>Join CampusLab to reserve laboratory workstations.</p>

    ${message ? `<p class="message" role="alert">${message}</p>` : ''}

    <form action="/register" method="POST">
      <label for="email">Email address</label>
      <input
        type="email"
        id="email"
        name="email"
        autocomplete="email"
        required
      >

      <label for="password">Password (minimum 8 characters)</label>
      <input
        type="password"
        id="password"
        name="password"
        minlength="8"
        autocomplete="new-password"
        required
      >

      <button type="submit">Create account</button>
    </form>

    <p>Already registered? <a href="/login">Sign in</a></p>
  </main>
</body>
</html>`;
}

router.get('/register', (req, res) => {
  res.status(200).send(renderRegisterPage());
});

// Review finding R5: limits on guessing passwords and on creating accounts.
// 5 failed sign-ins per account from one address, 20 per address over all accounts,
// in 15 minutes; 10 registrations per address per hour.
const MINUTE = 60 * 1000;
const accountFailures = createAttemptLimiter({ max: 5, windowMs: 15 * MINUTE });
const addressFailures = createAttemptLimiter({ max: 20, windowMs: 15 * MINUTE });
const registrations = createAttemptLimiter({ max: 10, windowMs: 60 * MINUTE });

const minutes = (ms) => Math.max(1, Math.ceil(ms / MINUTE));

router.post('/register', async (req, res) => {
  const { email, password } = req.body;

  const registerWait = registrations.retryAfterMs(req.ip);
  if (registerWait > 0) {
    return res.status(429).send(
      renderRegisterPage(`Too many registrations from your network. Try again in ${minutes(registerWait)} min.`)
    );
  }
  registrations.record(req.ip);

  if (!email || !password) {
    return res.status(400).send(
      renderRegisterPage('Please enter your email and password.')
    );
  }

  try {
    const result = await authService.register(email, password);

    if (result.error === 'INVALID_INPUT') {
      return res.status(400).send(
        renderRegisterPage(
          'Please enter a valid email and a password of at least 8 characters.'
        )
      );
    }

    if (result.error === 'EMAIL_ALREADY_REGISTERED') {
      return res.status(409).send(
        renderRegisterPage('An account with this email already exists.')
      );
    }

    req.session.user = result.user;
    return res.redirect('/workstations');
  } catch (error) {
    console.error('Registration error:', error.message);
    return res.status(500).send(
      renderRegisterPage('Registration failed. Please try again.')
    );
  }
});


// Start Google sign-in.
router.get('/auth/google', (req, res) => {
  try {
    const state = crypto.randomBytes(32).toString('hex');

    req.session.googleOAuthState = state;
    req.session.googleOAuthMode = 'login';

    const client = getGoogleClient();

    const url = client.generateAuthUrl({
      access_type: 'online',
      scope: ['openid', 'email', 'profile'],
      state,
      prompt: 'select_account'
    });

    res.redirect(url);
  } catch (error) {
    res.status(500).send('Google sign-in is currently unavailable.');
  }
});

// Start linking Google to an existing local account.
router.get('/auth/google/link', (req, res) => {
  if (!req.session.user) {
    return res.status(401).send('Please sign in before linking Google.');
  }

  if (req.session.user.google_sub) {
    return res.status(403).send(
      'This account already uses Google sign-in or has a Google account linked.'
    );
  }
  try {
    const state = crypto.randomBytes(32).toString('hex');

    req.session.googleOAuthState = state;
    req.session.googleOAuthMode = 'link';

    const client = getGoogleClient();

    const url = client.generateAuthUrl({
      access_type: 'online',
      scope: ['openid', 'email', 'profile'],
      state,
      prompt: 'select_account'
    });

    res.redirect(url);
  } catch (error) {
    res.status(500).send('Google account linking is currently unavailable.');
  }
});

// Handle Google's OAuth callback.
router.get('/auth/google/callback', async (req, res) => {
  const { code, state, error } = req.query;

  const expectedState = req.session.googleOAuthState;
  const mode = req.session.googleOAuthMode;

  delete req.session.googleOAuthState;
  delete req.session.googleOAuthMode;

  if (error) {
    return res.status(400).send('Google sign-in was cancelled or denied.');
  }

  if (
    !code ||
    !state ||
    !expectedState ||
    state !== expectedState ||
    !['login', 'link'].includes(mode)
  ) {
    return res.status(403).send('Invalid OAuth state. Please try again.');
  }

  try {
    const client = getGoogleClient();
    const { tokens } = await client.getToken(code);

    if (!tokens.id_token) {
      return res.status(401).send('Google did not provide a valid identity token.');
    }

    if (mode === 'link') {
      if (!req.session.user) {
        return res.status(401).send('Please sign in again before linking Google.');
      }

      const result = await authService.linkGoogleAccount(
        req.session.user.id,
        tokens.id_token
      );

      if (result.error) {
        return res.status(409).send(
          'This Google account could not be linked. It may already be linked to another account.'
        );
      }

      req.session.user = result.user;
      return res.redirect('/workstations');
    }

    const result = await authService.authenticateGoogle(tokens.id_token);

    if (result.error === 'ACCOUNT_LINK_REQUIRED') {
      return res.status(409).send(
        'An account with this email already exists. Sign in using your existing password first, then link Google from your account.'
      );
    }

    if (!result.user) {
      return res.status(401).send('Google sign-in failed.');
    }

    req.session.user = result.user;
    return res.redirect('/workstations');
  } catch (error) {
    console.error('Google OAuth error:', error.message);
    return res.status(500).send(
      'Google sign-in failed. Please try again.'
    );
  }
});


router.get('/login', (req, res) => {
  res.status(200).send(renderLoginPage());
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const isForm = req.headers['content-type'] &&
    req.headers['content-type'].includes('application/x-www-form-urlencoded');

  if (!email || !password) {
    if (isForm) {
      return res.status(400).send(
        renderLoginPage('Please enter both your email and password.')
      );
    }
    return res.status(400).json({ message: 'Email and password required' });
  }

  const accountKey = `${req.ip}|${String(email).trim().toLowerCase()}`;
  const loginWait = Math.max(accountFailures.retryAfterMs(accountKey), addressFailures.retryAfterMs(req.ip));
  if (loginWait > 0) {
    const message = `Too many sign-in attempts. Try again in ${minutes(loginWait)} min.`;
    if (isForm) return res.status(429).send(renderLoginPage(message));
    return res.status(429).json({ message });
  }

  try {
    const user = await authService.authenticate(email, password);

    if (user) {
      accountFailures.clear(accountKey);
      req.session.user = user;

      if (isForm) {
        return res.redirect('/workstations');
      }

      return res.status(200).json({ message: 'Login successful', user });
    }

    accountFailures.record(accountKey);
    addressFailures.record(req.ip);

    if (isForm) {
      return res.status(401).send(
        renderLoginPage('The email or password you entered is incorrect.')
      );
    }

    return res.status(401).json({ message: 'Invalid credentials' });
  } catch (error) {
    if (isForm) {
      return res.status(500).send(
        renderLoginPage('Something went wrong. Please try again.')
      );
    }

    return res.status(500).json({ message: 'Internal server error' });
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ message: 'Failed to log out' });
    }
    res.status(200).json({ message: 'Logged out' });
  });
});

module.exports = router;
