const express = require('express');
const session = require('express-session');
const authRoutes = require('./routes/authRoutes');
const workstationRoutes = require('./routes/workstationRoutes');

if (!process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET environment variable is required');
}

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false }
}));

app.use('/', authRoutes);
app.use('/', workstationRoutes);

module.exports = app;
