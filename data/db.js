
require('dotenv').config();

const { Pool } = require('pg');
const bcrypt = require('bcrypt');

const connectionString = process.env.NODE_ENV === 'test'
  ? process.env.TEST_DATABASE_URL
  : process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    process.env.NODE_ENV === 'test'
      ? 'missing TEST_DATABASE_URL: see .env.example'
      : 'missing DATABASE_URL: see .env.example'
  );
}

const pool = new Pool({
  connectionString,
  // Verify the server's certificate: Neon uses a publicly trusted one.
  ssl: { rejectUnauthorized: true }
});

// When the database restarts, idle connections in the pool fail and the pool emits
// 'error'. With no listener Node crashes the whole process (Render then shows 502).
// Log it instead: the pool replaces the connection and /health reports 503 meanwhile.
pool.on('error', (error) => {
  console.error('Idle database connection error:', error.message);
});

function toPostgres(sql) {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

async function getDb() {
  return pool.connect();
}

async function run(db, sql, params = []) {
  const result = await db.query(toPostgres(sql), params);

  return {
    ...result,
    lastID: result.rows[0]?.id,
    changes: result.rowCount
  };
}

async function get(db, sql, params = []) {
  const result = await db.query(toPostgres(sql), params);
  return result.rows[0];
}

async function all(db, sql, params = []) {
  const result = await db.query(toPostgres(sql), params);
  return result.rows;
}

async function initDb() {
  const db = await getDb();

  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT,
        role TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS labs (
        id SERIAL PRIMARY KEY,
        name TEXT UNIQUE NOT NULL
      );

      CREATE TABLE IF NOT EXISTS workstations (
        id SERIAL PRIMARY KEY,
        lab_id INTEGER NOT NULL REFERENCES labs(id),
        name TEXT NOT NULL,
        UNIQUE(lab_id, name)
      );

      CREATE TABLE IF NOT EXISTS bookings (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id),
        workstation_id INTEGER NOT NULL REFERENCES workstations(id),
        start_time TIMESTAMPTZ NOT NULL,
        end_time TIMESTAMPTZ NOT NULL
      );
    `);

    // Allow existing local accounts to remain unchanged while supporting Google-only accounts.
    await db.query(`
      ALTER TABLE users
      ALTER COLUMN password_hash DROP NOT NULL
    `);

    // Store Google's unique, verified account identifier.
    await db.query(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS google_sub TEXT UNIQUE
    `);

    const passwordHash = await bcrypt.hash('password123', 10);

    await db.query(
      `INSERT INTO users (email, password_hash, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING`,
      ['student@example.com', passwordHash, 'student']
    );

    await db.query(
      `INSERT INTO labs (name)
       VALUES ($1)
       ON CONFLICT (name) DO NOTHING`,
      ['Main Computer Lab']
    );

    const lab = await db.query(
      'SELECT id FROM labs WHERE name = $1',
      ['Main Computer Lab']
    );

    await db.query(
      `INSERT INTO workstations (lab_id, name)
       VALUES ($1, $2)
       ON CONFLICT (lab_id, name) DO NOTHING`,
      [lab.rows[0].id, 'Workstation 1']
    );

    // Seed additional teaching laboratories and one workstation in each.
    const additionalLabs = [
      'Programming Lab',
      'Networking Lab',
      'Multimedia Lab',
      'Engineering Lab'
    ];

    for (const labName of additionalLabs) {
      await db.query(
        `INSERT INTO labs (name)
         VALUES ($1)
         ON CONFLICT (name) DO NOTHING`,
        [labName]
      );

      const additionalLab = await db.query(
        'SELECT id FROM labs WHERE name = $1',
        [labName]
      );

      await db.query(
        `INSERT INTO workstations (lab_id, name)
         VALUES ($1, $2)
         ON CONFLICT (lab_id, name) DO NOTHING`,
        [additionalLab.rows[0].id, 'Workstation 1']
      );
    }
  } finally {
    db.release();
  }
}

module.exports = {
  pool,
  getDb,
  initDb,
  run,
  get,
  all
};
