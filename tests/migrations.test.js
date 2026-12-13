process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../data/db');
const { migrate, listMigrationFiles } = require('../data/migrate');

before(async () => {
  await db.initDb();
});

after(async () => {
  await db.pool.end();
});

test('[AC-40] every numbered migration has run exactly once and is recorded', async () => {
  const files = listMigrationFiles();
  assert.deepEqual(files.slice(0, 3), [
    '001_create_core_tables.sql',
    '002_google_sign_in.sql',
    '003_lab_staff.sql'
  ]);

  const connection = await db.getDb();
  try {
    const recorded = (await connection.query('SELECT version FROM schema_migrations ORDER BY version')).rows
      .map((row) => row.version)
      .filter((version) => files.includes(version));
    assert.deepEqual(recorded, files);

    // Running again changes nothing.
    assert.deepEqual(await migrate(connection), []);
  } finally {
    connection.release();
  }
});

test('[AC-40] the lab_staff table links users and labs many-to-many', async () => {
  const connection = await db.getDb();
  try {
    const keys = await connection.query(`
      SELECT kcu.column_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
      WHERE tc.table_name = 'lab_staff' AND tc.constraint_type = 'PRIMARY KEY'
      ORDER BY kcu.column_name
    `);
    assert.deepEqual(keys.rows.map((row) => row.column_name), ['lab_id', 'user_id']);
  } finally {
    connection.release();
  }
});

test('[AC-40] a failing migration is rolled back and not recorded; other files are ignored', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migrations-'));
  fs.writeFileSync(path.join(dir, 'README.md'), 'not a migration');
  fs.writeFileSync(path.join(dir, '900_test_creates_then_fails.sql'),
    'CREATE TABLE test_should_not_exist (id INTEGER); SELECT * FROM no_such_table;');

  assert.deepEqual(listMigrationFiles(dir), ['900_test_creates_then_fails.sql']);

  const connection = await db.getDb();
  try {
    await assert.rejects(migrate(connection, dir), /Migration 900_test_creates_then_fails\.sql failed/);

    const table = await connection.query("SELECT to_regclass('public.test_should_not_exist') AS name");
    assert.equal(table.rows[0].name, null);

    const recorded = await connection.query(
      'SELECT 1 FROM schema_migrations WHERE version = $1', ['900_test_creates_then_fails.sql']
    );
    assert.equal(recorded.rows.length, 0);
  } finally {
    connection.release();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
