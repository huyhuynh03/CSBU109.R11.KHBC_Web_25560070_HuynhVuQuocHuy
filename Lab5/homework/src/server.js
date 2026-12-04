'use strict';
const config = require('./config');
const { connectDB } = require('./db');
const { httpServer } = require('./app');
const { startAllJobs } = require('./jobs');

async function main() {
  await connectDB();
  startAllJobs();
  httpServer.listen(config.port, () => console.log(`[SERVER] listening on http://localhost:${config.port}`));
  const shutdown = () => httpServer.close(async () => { await require('./db').disconnectDB(); process.exit(0); });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
main().catch((error) => { console.error('[SERVER] Failed to start:', error); process.exit(1); });
