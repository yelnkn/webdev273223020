const app = require('./app');
const { initDb, pool } = require('./data/db');

const PORT = process.env.PORT || 3000;

async function start() {
  await initDb();
  const server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });

  // Render sends SIGTERM to the old instance during a deploy: finish open requests,
  // close the database pool, then exit cleanly instead of being killed.
  process.on('SIGTERM', () => {
    console.log('SIGTERM received: shutting down');
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
  });
}

if (require.main === module) {
  start().catch(console.error);
}

module.exports = { start };
