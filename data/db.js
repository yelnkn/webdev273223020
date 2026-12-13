
require('dotenv').config();

const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const { migrate } = require('./migrate');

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
    // The schema comes from the numbered files in migrations/ (data/migrate.js).
    await migrate(db);

    // Seed data for the demo: not schema, so it is not a migration.
    const passwordHash = await bcrypt.hash('password123', 10);

    await db.query(
      `INSERT INTO users (email, password_hash, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING`,
      ['student@example.com', passwordHash, 'student']
    );

    await db.query(
      `INSERT INTO users (email, password_hash, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING`,
      ['staff@example.com', passwordHash, 'staff']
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

    // The demo staff member looks after two of the labs.
    await db.query(
      `INSERT INTO lab_staff (user_id, lab_id)
       SELECT users.id, labs.id
       FROM users, labs
       WHERE users.email = 'staff@example.com'
         AND labs.name IN ('Main Computer Lab', 'Programming Lab')
       ON CONFLICT DO NOTHING`
    );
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
