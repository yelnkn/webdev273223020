
const db = require('./db');

async function getLabsWithWorkstations() {
  let connection;

  try {
    connection = await db.getDb();

    const labs = await db.all(connection, 'SELECT * FROM labs');
    const workstations = await db.all(
      connection,
      'SELECT * FROM workstations'
    );

    return labs.map((lab) => ({
      ...lab,
      workstations: workstations.filter(
        (workstation) => workstation.lab_id === lab.id
      )
    }));
  } catch (error) {
    throw new Error(`Failed to retrieve labs and workstations: ${error.message}`);
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

async function getWorkstationById(workstationId) {
  let connection;

  try {
    connection = await db.getDb();

    return await db.get(
      connection,
      'SELECT * FROM workstations WHERE id = ?',
      [workstationId]
    );
  } catch (error) {
    throw new Error(`Failed to retrieve workstation: ${error.message}`);
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

// Every workstation with whether it is free for the whole of [startTime, endTime).
async function getAvailability(startTime, endTime) {
  const connection = await db.getDb();

  try {
    return await db.all(
      connection,
      `SELECT
         workstations.id,
         workstations.name,
         labs.id AS lab_id,
         labs.name AS lab_name,
         NOT EXISTS (
           SELECT 1 FROM bookings
           WHERE bookings.workstation_id = workstations.id
             AND bookings.start_time < ?
             AND ? < bookings.end_time
         ) AS available
       FROM workstations
       INNER JOIN labs ON labs.id = workstations.lab_id
       ORDER BY labs.name, workstations.name`,
      [endTime, startTime]
    );
  } finally {
    connection.release();
  }
}

module.exports = {
  getLabsWithWorkstations,
  getWorkstationById,
  getAvailability
};
