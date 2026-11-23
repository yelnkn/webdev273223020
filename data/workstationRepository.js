const db = require('./db');

async function getLabsWithWorkstations() {
  let connection;
  try {
    connection = await db.getDb();
    // Query labs and workstations
    const labs = await new Promise((resolve, reject) => {
      connection.all('SELECT * FROM labs', [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });

    const workstations = await new Promise((resolve, reject) => {
      connection.all('SELECT * FROM workstations', [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });

    return labs.map(lab => ({
      ...lab,
      workstations: workstations.filter(w => w.lab_id === lab.id)
    }));
  } catch (error) {
    throw new Error(`Failed to retrieve labs and workstations: ${error.message}`);
  } finally {
    if (connection) {
      await new Promise((resolve, reject) => {
        connection.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }
  }
}

async function getWorkstationById(workstationId) {
  let connection;
  try {
    connection = await db.getDb();
    const result = await db.get(connection, 'SELECT * FROM workstations WHERE id = ?', [workstationId]);
    return result || null;
  } catch (error) {
    throw error;
  } finally {
    if (connection) {
      await new Promise((resolve, reject) => {
        connection.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }
  }
}

module.exports = {
  getLabsWithWorkstations,
  getWorkstationById
};
