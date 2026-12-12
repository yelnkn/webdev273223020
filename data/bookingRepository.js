
const db = require('./db');

function normalizeBooking(booking) {
  if (!booking) return booking;

  return {
    ...booking,
    start_time: new Date(booking.start_time).toISOString(),
    end_time: new Date(booking.end_time).toISOString()
  };
}

async function getOverlappingBookings(conn, workstationId, startTime, endTime) {
  return db.all(
    conn,
    `SELECT * FROM bookings
     WHERE workstation_id = ?
       AND start_time < ?
       AND end_time > ?`,
    [workstationId, endTime, startTime]
  );
}

async function createBooking({ userId, workstationId, startTime, endTime }) {
  let conn;

  try {
    conn = await db.getDb();
    await db.run(conn, 'BEGIN');

    // Serialize booking attempts for the same workstation.
    await conn.query(
      'SELECT pg_advisory_xact_lock($1::bigint)',
      [workstationId]
    );

    const overlapping = await getOverlappingBookings(
      conn,
      workstationId,
      startTime,
      endTime
    );

    if (overlapping.length > 0) {
      const error = new Error('Booking overlaps with an existing reservation');
      error.code = 'CONFLICT';
      throw error;
    }

    const result = await db.run(
      conn,
      `INSERT INTO bookings
       (user_id, workstation_id, start_time, end_time)
       VALUES (?, ?, ?, ?)
       RETURNING id`,
      [userId, workstationId, startTime, endTime]
    );

    await db.run(conn, 'COMMIT');

    return {
      id: result.lastID,
      user_id: userId,
      workstation_id: workstationId,
      start_time: new Date(startTime).toISOString(),
      end_time: new Date(endTime).toISOString()
    };
  } catch (error) {
    if (conn) {
      try {
        await db.run(conn, 'ROLLBACK');
      } catch (rollbackError) {
        // Preserve the original error.
      }
    }

    throw error;
  } finally {
    if (conn) conn.release();
  }
}

async function getBookingsByUser(userId) {
  let conn;

  try {
    conn = await db.getDb();

    const bookings = await db.all(
      conn,
      'SELECT * FROM bookings WHERE user_id = ?',
      [userId]
    );

    return bookings.map(normalizeBooking);
  } finally {
    if (conn) conn.release();
  }
}

async function getAllBookings() {
  let conn;

  try {
    conn = await db.getDb();

    const bookings = await db.all(
      conn,
      `SELECT
         bookings.id,
         bookings.user_id,
         users.email AS booked_by,
         bookings.workstation_id,
         workstations.name AS workstation_name,
         labs.id AS lab_id,
         labs.name AS lab_name,
         bookings.start_time,
         bookings.end_time
       FROM bookings
       INNER JOIN users ON users.id = bookings.user_id
       INNER JOIN workstations ON workstations.id = bookings.workstation_id
       INNER JOIN labs ON labs.id = workstations.lab_id
       ORDER BY bookings.start_time ASC`
    );

    return bookings.map(normalizeBooking);
  } finally {
    if (conn) conn.release();
  }
}

async function getBookingById(bookingId) {
  let conn;

  try {
    conn = await db.getDb();

    const booking = await db.get(
      conn,
      'SELECT * FROM bookings WHERE id = ?',
      [bookingId]
    );

    return normalizeBooking(booking);
  } finally {
    if (conn) conn.release();
  }
}

async function deleteBooking(bookingId) {
  let conn;

  try {
    conn = await db.getDb();

    return await db.run(
      conn,
      'DELETE FROM bookings WHERE id = ?',
      [bookingId]
    );
  } finally {
    if (conn) conn.release();
  }
}

module.exports = {
  createBooking,
  getBookingsByUser,
  getAllBookings,
  getBookingById,
  deleteBooking
};
