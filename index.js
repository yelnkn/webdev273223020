const app = require('./app');
const { initDb } = require('./data/db');

const PORT = process.env.PORT || 3000;

async function start() {
  await initDb();
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

if (require.main === module) {
  start().catch(console.error);
}

module.exports = { start };
