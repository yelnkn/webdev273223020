
process.env.NODE_ENV = 'test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { initDb, getDb, pool } = require('../data/db');

before(async () => {
  await initDb();
});

after(async () => {
  await pool.end();
});

test('[AC-13] Database migration creates bookings table with correct foreign keys on a fresh database', async () => {
  const connection = await getDb();

  try {
    // 1. Confirm bookings table exists.
    const tableResult = await connection.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = 'bookings'
    `);

    assert.equal(tableResult.rows.length, 1);
    assert.equal(tableResult.rows[0].table_name, 'bookings');

    // 2. Confirm foreign keys reference users(id) and workstations(id).
    const foreignKeyResult = await connection.query(`
      SELECT
        ccu.table_name AS referenced_table,
        ccu.column_name AS referenced_column
      FROM information_schema.table_constraints AS tc
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
        AND tc.constraint_schema = kcu.constraint_schema
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
        AND ccu.constraint_schema = tc.constraint_schema
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_schema = 'public'
        AND tc.table_name = 'bookings'
    `);

    const foreignKeys = foreignKeyResult.rows;

    const userFk = foreignKeys.find(
      (fk) => fk.referenced_table === 'users'
    );

    const workstationFk = foreignKeys.find(
      (fk) => fk.referenced_table === 'workstations'
    );

    assert.ok(userFk, 'Foreign key should reference users table');
    assert.ok(workstationFk, 'Foreign key should reference workstations table');

    assert.equal(userFk.referenced_column, 'id');
    assert.equal(workstationFk.referenced_column, 'id');
  } finally {
    connection.release();
  }
});


test('[AC-30] Database initialization seeds additional laboratories idempotently', async () => {
  await initDb();
  await initDb();

  const connection = await getDb();
  try {
    const result = await connection.query(`
      SELECT labs.name, COUNT(workstations.id)::int AS workstation_count
      FROM labs
      LEFT JOIN workstations ON workstations.lab_id = labs.id
      WHERE labs.name IN (
        'Main Computer Lab',
        'Programming Lab',
        'Networking Lab',
        'Multimedia Lab',
        'Engineering Lab'
      )
      GROUP BY labs.name
      ORDER BY labs.name
    `);

    assert.equal(result.rows.length, 5);
    assert.ok(result.rows.every(lab => lab.workstation_count >= 1));
  } finally {
    connection.release();
  }
});
