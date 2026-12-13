// Runs the numbered SQL files in migrations/ that have not run yet, in order, and
// records each one in schema_migrations. A migration that has run is never edited:
// a change to the schema is always a new, higher-numbered file (AGENTS.md).

const fs = require('node:fs');
const path = require('node:path');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');
const MIGRATION_FILE = /^\d{3}_[a-z0-9_]+\.sql$/;
// Any fixed number: only one process at a time may run migrations.
const LOCK_ID = 273223020;

function listMigrationFiles(dir = MIGRATIONS_DIR) {
  return fs.readdirSync(dir).filter((name) => MIGRATION_FILE.test(name)).sort();
}

async function migrate(connection, dir = MIGRATIONS_DIR) {
  await connection.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);

  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    const done = await connection.query('SELECT version FROM schema_migrations');
    const applied = new Set(done.rows.map((row) => row.version));
    const ranNow = [];

    for (const file of listMigrationFiles(dir)) {
      if (applied.has(file)) continue;

      const sql = fs.readFileSync(path.join(dir, file), 'utf8');

      // Each migration and its record succeed or fail together.
      await connection.query('BEGIN');
      try {
        await connection.query(sql);
        await connection.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
        await connection.query('COMMIT');
      } catch (error) {
        await connection.query('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${error.message}`);
      }

      ranNow.push(file);
    }

    return ranNow;
  } finally {
    await connection.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]);
  }
}

module.exports = { migrate, listMigrationFiles };
