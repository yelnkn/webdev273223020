// SQL for the staff features: laboratories, workstations, who looks after which lab
// (the lab_staff many-to-many table), and the bookings in a staff member's labs.

const db = require('./db');

// Postgres error code for a UNIQUE constraint violation.
const UNIQUE_VIOLATION = '23505';

async function getLabById(labId) {
  const conn = await db.getDb();
  try {
    return await db.get(conn, 'SELECT * FROM labs WHERE id = ?', [labId]);
  } finally {
    conn.release();
  }
}

async function getLabsForStaff(userId) {
  const conn = await db.getDb();
  try {
    return await db.all(
      conn,
      `SELECT labs.id, labs.name
       FROM labs
       INNER JOIN lab_staff ON lab_staff.lab_id = labs.id
       WHERE lab_staff.user_id = ?
       ORDER BY labs.name`,
      [userId]
    );
  } finally {
    conn.release();
  }
}

async function isStaffOfLab(userId, labId) {
  const conn = await db.getDb();
  try {
    const row = await db.get(
      conn,
      'SELECT 1 AS yes FROM lab_staff WHERE user_id = ? AND lab_id = ?',
      [userId, labId]
    );
    return Boolean(row);
  } finally {
    conn.release();
  }
}

// Creates the lab and makes its creator one of its staff, in one transaction.
// Returns null when a lab with that name already exists.
async function createLabForStaff(name, userId) {
  const conn = await db.getDb();
  try {
    await conn.query('BEGIN');
    const lab = await db.get(conn, 'INSERT INTO labs (name) VALUES (?) RETURNING id, name', [name]);
    await db.run(conn, 'INSERT INTO lab_staff (user_id, lab_id) VALUES (?, ?)', [userId, lab.id]);
    await conn.query('COMMIT');
    return lab;
  } catch (error) {
    await conn.query('ROLLBACK');
    if (error.code === UNIQUE_VIOLATION) return null;
    throw new Error(`Failed to create laboratory: ${error.message}`);
  } finally {
    conn.release();
  }
}

// Returns null when the lab already has a workstation with that name.
async function createWorkstation(labId, name) {
  const conn = await db.getDb();
  try {
    return await db.get(
      conn,
      'INSERT INTO workstations (lab_id, name) VALUES (?, ?) RETURNING id, lab_id, name',
      [labId, name]
    );
  } catch (error) {
    if (error.code === UNIQUE_VIOLATION) return null;
    throw new Error(`Failed to create workstation: ${error.message}`);
  } finally {
    conn.release();
  }
}

async function getBookingsForStaff(userId) {
  const conn = await db.getDb();
  try {
    const rows = await db.all(
      conn,
      `SELECT
         bookings.id,
         users.email AS booked_by,
         workstations.name AS workstation_name,
         labs.id AS lab_id,
         labs.name AS lab_name,
         bookings.start_time,
         bookings.end_time
       FROM bookings
       INNER JOIN users ON users.id = bookings.user_id
       INNER JOIN workstations ON workstations.id = bookings.workstation_id
       INNER JOIN labs ON labs.id = workstations.lab_id
       INNER JOIN lab_staff ON lab_staff.lab_id = labs.id
       WHERE lab_staff.user_id = ?
       ORDER BY bookings.start_time ASC`,
      [userId]
    );
    return rows.map((row) => ({
      ...row,
      start_time: new Date(row.start_time).toISOString(),
      end_time: new Date(row.end_time).toISOString()
    }));
  } finally {
    conn.release();
  }
}

module.exports = {
  getLabById,
  getLabsForStaff,
  isStaffOfLab,
  createLabForStaff,
  createWorkstation,
  getBookingsForStaff
};
