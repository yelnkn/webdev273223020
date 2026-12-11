const db = require('./db');

async function getOverlappingBookings(conn, workstationId, startTime, endTime) {
  return await new Promise((resolve, reject) => {
    conn.all(
      'SELECT * FROM bookings WHERE workstation_id = ? AND start_time < ? AND end_time > ?',
      [workstationId, endTime, startTime],
      (error, rows) => {
        if (error) reject(error);
        else resolve(rows);
      }
    );
  });
}
async function createBooking({ userId, workstationId, startTime, endTime }) {
  let conn;
  try {
    conn = await db.getDb();
    await db.run(conn, 'BEGIN IMMEDIATE');

    const overlapping = await getOverlappingBookings(conn, workstationId, startTime, endTime);
    if (overlapping.length > 0) {
      const err = new Error('Booking overlaps with an existing reservation');
      err.code = 'CONFLICT';
      throw err;
    }

    const result = await db.run(
      conn,
      'INSERT INTO bookings (user_id, workstation_id, start_time, end_time) VALUES (?, ?, ?, ?)',
      [userId, workstationId, startTime, endTime]
    );

    await db.run(conn, 'COMMIT');

    return {
      id: result.lastID,
      user_id: userId,
      workstation_id: workstationId,
      start_time: startTime,
      end_time: endTime
    };
  } catch (error) {
    if (conn) {
      try {
        await db.run(conn, 'ROLLBACK');
      } catch (rollbackError) {
        // Preserve original error if rollback fails
      }
    }
    throw error;
  } finally {
    if (conn) {
      await new Promise((resolve, reject) => {
        conn.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }
  }
}

async function getBookingsByUser(userId) {
  let conn;
  try {
    conn = await db.getDb();

    return await new Promise((resolve, reject) => {
      conn.all(
        'SELECT * FROM bookings WHERE user_id = ?',
        [userId],
        (error, rows) => {
          if (error) reject(error);
          else resolve(rows);
        }
      );
    });
  } finally {
    if (conn) {
      await new Promise((resolve, reject) => {
        conn.close(err => err ? reject(err) : resolve());
      });
    }
  }
}

async function getBookingById(bookingId) {
  let conn;
  try {
    conn = await db.getDb();
    return await db.get(conn, 'SELECT * FROM bookings WHERE id = ?', [bookingId]);
  } catch (error) {
    throw error;
  } finally {
    if (conn) {
      await new Promise((resolve, reject) => {
        conn.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }
  }
}

async function deleteBooking(bookingId) {
  let conn;
  try {
    conn = await db.getDb();
    const result = await db.run(conn, 'DELETE FROM bookings WHERE id = ?', [bookingId]);
    return result;
  } catch (error) {
    throw error;
  } finally {
    if (conn) {
      await new Promise((resolve, reject) => {
        conn.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }
  }
}

module.exports = {
  createBooking,
  getBookingsByUser,
  getBookingById,
  deleteBooking
};
