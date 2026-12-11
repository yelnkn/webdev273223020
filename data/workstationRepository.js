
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

module.exports = {
  getLabsWithWorkstations,
  getWorkstationById
};
