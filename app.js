
require('dotenv').config();

const express = require('express');
const session = require('express-session');
const authRoutes = require('./routes/authRoutes');
const workstationRoutes = require('./routes/workstationRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const suggestionRoutes = require('./routes/suggestionRoutes');
const staffRoutes = require('./routes/staffRoutes');
const availabilityRoutes = require('./routes/availabilityRoutes');
const { pool } = require('./data/db');
const { sessionCookie, trustProxy } = require('./lib/sessionConfig');
const { sameOriginOnly } = require('./lib/sameOrigin');

if (!process.env.SESSION_SECRET) {
  throw new Error('missing SESSION_SECRET: see .env.example');
}

const app = express();
app.set('trust proxy', trustProxy());

app.use(sameOriginOnly);
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'ok', db: 'ok' });
  } catch (error) {
    console.error('Health check database failure:', error.message);
    res.status(503).json({ status: 'error', db: 'down' });
  }
});

app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: sessionCookie()
}));

// The site root sends people to the right starting page.
app.get('/', (req, res) => {
  res.redirect(req.session && req.session.user ? '/workstations' : '/login');
});

app.use('/', authRoutes);
app.use('/', workstationRoutes);
app.use('/', bookingRoutes);
app.use('/', suggestionRoutes);
app.use('/', staffRoutes);
app.use('/', availabilityRoutes);

// Handle unknown routes.
app.use((req, res) => {
  res.status(404).send('Not Found');
});

// Central error handler.
app.use((error, req, res, next) => {
  console.error('Application error:', error.message);

  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).send('Bad Request');
  }

  return res.status(500).send('Internal Server Error');
});

module.exports = app;
