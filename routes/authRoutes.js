
const express = require('express');
const router = express.Router();
const authService = require('../services/authService');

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
      --navy: #14263d;
      --navy-light: #203b59;
      --teal: #27877e;
      --teal-dark: #1d6c65;
      --background: #f3f5f7;
      --surface: #ffffff;
      --text: #202c3b;
      --muted: #718096;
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
      gap: 12px;
      color: white;
      text-decoration: none;
      font-size: 1.2rem;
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
      padding: 65px 0;
      display: grid;
      grid-template-columns: 1.1fr 0.9fr;
      align-items: center;
      gap: 75px;
    }

    .intro {
      max-width: 520px;
    }

    .eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      margin-bottom: 20px;
      color: var(--teal-dark);
      font-size: 0.78rem;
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
      margin: 0 0 18px;
      color: var(--navy);
      font-family: Georgia, "Times New Roman", serif;
      font-size: clamp(2.5rem, 5vw, 3.8rem);
      font-weight: 500;
      line-height: 1.12;
      letter-spacing: -1.5px;
    }

    .intro-text {
      max-width: 440px;
      color: var(--muted);
      font-size: 1.05rem;
    }

    .illustration {
      margin-top: 42px;
      padding: 25px;
      min-height: 190px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 18px;
      background: #e7eef0;
      border: 1px solid #dce5e7;
      border-radius: 16px;
    }

    .book {
      width: 95px;
      height: 112px;
      padding: 12px;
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
      padding: 12px;
      background: var(--navy);
      border: 5px solid #304a63;
      border-radius: 9px;
    }

    .screen-line {
      height: 7px;
      margin: 7px 0;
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
      gap: 18px;
      margin-top: 28px;
    }

    .feature {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      color: #536274;
      font-size: 0.9rem;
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
      padding: 38px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      box-shadow: 0 14px 40px rgb(20 38 61 / 7%);
    }

    .card-heading {
      margin: 0;
      color: var(--navy);
      font-family: Georgia, "Times New Roman", serif;
      font-size: 1.8rem;
      font-weight: 500;
    }

    .card-description {
      margin: 7px 0 28px;
      color: var(--muted);
      font-size: 0.92rem;
    }

    .error-message {
      margin-bottom: 20px;
      padding: 12px 14px;
      color: var(--danger);
      background: #fff0f0;
      border: 1px solid #f1d0d0;
      border-radius: 8px;
      font-size: 0.9rem;
    }

    label {
      display: block;
      margin: 18px 0 7px;
      color: var(--text);
      font-size: 0.9rem;
      font-weight: 650;
    }

    input {
      width: 100%;
      min-height: 49px;
      padding: 12px 14px;
      color: var(--text);
      background: #fbfcfd;
      border: 1px solid #d8e0e7;
      border-radius: 8px;
      font: inherit;
      transition: border-color 0.2s, box-shadow 0.2s;
    }

    input:focus {
      outline: none;
      border-color: var(--teal);
      box-shadow: 0 0 0 3px rgb(39 135 126 / 13%);
    }

    button {
      width: 100%;
      min-height: 50px;
      margin-top: 27px;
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
      margin: 22px 0 0;
      padding-top: 18px;
      color: var(--muted);
      border-top: 1px solid var(--border);
      font-size: 0.82rem;
      text-align: center;
    }

    @media (max-width: 800px) {
      main {
        grid-template-columns: 1fr;
        gap: 40px;
        padding: 45px 0;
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
        margin-top: 25px;
      }
    }

    @media (max-width: 480px) {
      .topbar {
        height: 65px;
        padding: 0 20px;
      }

      main {
        width: min(100% - 28px, 520px);
        padding: 35px 0;
      }

      h1 {
        font-size: 2.5rem;
      }

      .login-card {
        padding: 25px 21px;
      }

      .feature-list {
        grid-template-columns: 1fr;
      }

      .illustration {
        min-height: 150px;
        padding: 18px;
        gap: 12px;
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

      <p class="card-footer">
        University Laboratory Booking System
      </p>
    </section>
  </main>
</body>
</html>`;
}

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

  try {
    const user = await authService.authenticate(email, password);

    if (user) {
      req.session.user = user;

      if (isForm) {
        return res.redirect('/workstations');
      }

      return res.status(200).json({ message: 'Login successful', user });
    }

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
