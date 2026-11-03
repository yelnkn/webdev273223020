const db = require('./db');

async function getUserByEmail(email) {
  let connection;
  try {
    connection = await db.getDb();
    return await db.get(connection, 'SELECT * FROM users WHERE email = ?', [email]);
  } catch (error) {
    throw new Error(`Failed to retrieve user by email: ${error.message}`);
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

module.exports = { getUserByEmail };
