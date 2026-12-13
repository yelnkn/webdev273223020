
const db = require('./db');

async function getUserByEmail(email) {
  let connection;

  try {
    connection = await db.getDb();

    return await db.get(
      connection,
      'SELECT * FROM users WHERE email = ?',
      [email]
    );
  } catch (error) {
    throw new Error(`Failed to retrieve user by email: ${error.message}`);
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

async function getUserByGoogleSub(googleSub) {
  let connection;

  try {
    connection = await db.getDb();

    return await db.get(
      connection,
      'SELECT * FROM users WHERE google_sub = ?',
      [googleSub]
    );
  } catch (error) {
    throw new Error(`Failed to retrieve Google user: ${error.message}`);
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

async function createGoogleUser(email, googleSub) {
  let connection;

  try {
    connection = await db.getDb();

    return await db.get(
      connection,
      `INSERT INTO users (email, password_hash, role, google_sub)
       VALUES (?, NULL, ?, ?)
       RETURNING id, email, role, google_sub`,
      [email, 'student', googleSub]
    );
  } catch (error) {
    throw new Error(`Failed to create Google user: ${error.message}`);
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

async function linkGoogleAccount(userId, googleSub) {
  let connection;

  try {
    connection = await db.getDb();

    const result = await db.run(
      connection,
      `UPDATE users
       SET google_sub = ?
       WHERE id = ? AND google_sub IS NULL
       RETURNING id`,
      [googleSub, userId]
    );

    return result.changes === 1;
  } catch (error) {
    throw new Error(`Failed to link Google account: ${error.message}`);
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

async function createLocalUser(email, passwordHash) {
  let connection;

  try {
    connection = await db.getDb();

    return await db.get(
      connection,
      `INSERT INTO users (email, password_hash, role)
       VALUES (?, ?, ?)
       RETURNING id, email, role, google_sub`,
      [email, passwordHash, 'student']
    );
  } catch (error) {
    if (error.code === '23505') {
      return null;
    }

    throw new Error(`Failed to create local user: ${error.message}`);
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

async function getUserById(userId) {
  const connection = await db.getDb();

  try {
    return await db.get(
      connection,
      'SELECT id, email, role FROM users WHERE id = ?',
      [userId]
    );
  } finally {
    connection.release();
  }
}

module.exports = {
  getUserById,
  getUserByEmail,
  getUserByGoogleSub,
  createGoogleUser,
  linkGoogleAccount,
  createLocalUser
};
