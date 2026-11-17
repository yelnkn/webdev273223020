const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const path = require('path');

function getDb() {
  const dbPath = process.env.DB_PATH || path.join(__dirname, '../database.sqlite');
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath, (err) => {
      if (err) {
        return reject(err);
      }
    });

    db.run('PRAGMA foreign_keys = ON;', (err) => {
      if (err) {
        db.close(() => {
          reject(err);
        });
        return;
      }
      resolve(db);
    });
  });
}

function run(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

async function initDb() {
  const db = await getDb();
  try {
    await run(db, `
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL
      )
    `);

    await run(db, `
      CREATE TABLE IF NOT EXISTS labs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL
      )
    `);

    await run(db, `
      CREATE TABLE IF NOT EXISTS workstations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lab_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        FOREIGN KEY (lab_id) REFERENCES labs(id),
        UNIQUE(lab_id, name)
      )
    `);

    await run(db, `
      CREATE TABLE IF NOT EXISTS bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        workstation_id INTEGER NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (workstation_id) REFERENCES workstations(id)
      )
    `);

    const studentEmail = 'student@example.com';
    const studentPassword = 'password123';

    const existingUser = await get(db, `SELECT id FROM users WHERE email = ?`, [studentEmail]);
    if (!existingUser) {
      const passwordHash = await bcrypt.hash(studentPassword, 10);
      await run(db, `INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)`, [
        studentEmail,
        passwordHash,
        'student'
      ]);
    }

    const labName = 'Main Computer Lab';
    await run(db, `INSERT OR IGNORE INTO labs (name) VALUES (?)`, [labName]);

    const lab = await get(db, `SELECT id FROM labs WHERE name = ?`, [labName]);
    if (lab) {
      await run(
        db,
        `INSERT OR IGNORE INTO workstations (lab_id, name) VALUES (?, ?)`,
        [lab.id, 'Workstation 1']
      );
    }
  } finally {
    await new Promise((resolve, reject) => {
      db.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }
}

module.exports = {
  getDb,
  initDb,
  run,
  get
};
