const bcrypt = require('bcrypt');
const userRepository = require('../data/userRepository');

async function authenticate(email, password) {
  const user = await userRepository.getUserByEmail(email);
  if (!user) return null;

  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) return null;

  const { password_hash, ...userWithoutPassword } = user;
  return userWithoutPassword;
}

module.exports = { authenticate };
