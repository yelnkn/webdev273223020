const express = require('express');
const router = express.Router();
const authService = require('../services/authService');

router.get('/login', (req, res) => {
  res.setHeader('Content-Type', 'text/html');
  res.status(200).send(`<!DOCTYPE html>
<html>
<head><title>Sign In</title></head>
<body>
<h1>Sign In</h1>
<form action="/login" method="POST">
  <label>Email: <input type="email" name="email" required></label><br>
  <label>Password: <input type="password" name="password" required></label><br>
  <button type="submit">Sign In</button>
</form>
</body>
</html>`);
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const isForm = req.headers['content-type'] && req.headers['content-type'].includes('application/x-www-form-urlencoded');

  if (!email || !password) {
    if (isForm) {
      res.setHeader('Content-Type', 'text/html');
      return res.status(400).send('<p>Email and password required</p><a href="/login">Back</a>');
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
      res.setHeader('Content-Type', 'text/html');
      return res.status(401).send('<p>Invalid credentials</p><a href="/login">Try again</a>');
    }
    res.status(401).json({ message: 'Invalid credentials' });
  } catch (error) {
    if (isForm) {
      res.setHeader('Content-Type', 'text/html');
      return res.status(500).send('<p>Internal server error</p><a href="/login">Back</a>');
    }
    res.status(500).json({ message: 'Internal server error' });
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
