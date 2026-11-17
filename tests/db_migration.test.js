const path = require('path');
const os = require('os');
const fs = require('fs');

const tempDbPath = path.join(os.tmpdir(), `test-db-migration-${Date.now()}-${Math.random().toString(36).substring(7)}.sqlite`);
process.env.DB_PATH = tempDbPath;

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { initDb, getDb, get } = require('../data/db');

before(async () => {
  // Ensure database file does not exist before initDb
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
  assert.strictEqual(fs.existsSync(tempDbPath), false);
  await initDb();
});

after(() => {
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
  delete process.env.DB_PATH;
});

test('[AC-13] Database migration creates bookings table with correct foreign keys on a fresh database', async () => {
  assert.strictEqual(fs.existsSync(tempDbPath), true);

  const db = await getDb();
  try {
    // 1. Confirm bookings table exists
    const tableRow = await get(db, `SELECT name FROM sqlite_master WHERE type='table' AND name='bookings'`);
    assert.ok(tableRow, 'Bookings table should exist');
    assert.strictEqual(tableRow.name, 'bookings');

    // 2. Confirm foreign keys reference users(id) and workstations(id)
    const foreignKeys = await new Promise((resolve, reject) => {
      db.all(`PRAGMA foreign_key_list(bookings);`, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });

    const referencedTables = foreignKeys.map(fk => fk.table);
    assert.ok(referencedTables.includes('users'), 'Foreign key should reference users table');
    assert.ok(referencedTables.includes('workstations'), 'Foreign key should reference workstations table');

    const userFk = foreignKeys.find(fk => fk.table === 'users');
    const workstationFk = foreignKeys.find(fk => fk.table === 'workstations');

    assert.strictEqual(userFk.to, 'id');
    assert.strictEqual(workstationFk.to, 'id');
  } finally {
    await new Promise((resolve, reject) => db.close(resolve));
  }
});
