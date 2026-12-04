'use strict';

const config = require('./config');
const { connectDB } = require('./db');
const { httpServer } = require('./app');
const { startAllJobs } = require('./jobs');

async function main() {
  await connectDB();
  startAllJobs();

  httpServer.listen(config.port, () => {
    console.log(`[SERVER] pid ${process.pid} listening on http://localhost:${config.port}`);
    console.log(`[SERVER] NODE_APP_INSTANCE=${process.env.NODE_APP_INSTANCE ?? '(not set)'}`);
  });

  const shutdown = (signal) => {
    console.log(`[SERVER] ${signal} received - closing server (pid ${process.pid})`);
    httpServer.close(async () => {
      try {
        await require('./db').disconnectDB();
      } finally {
        process.exit(0);
      }
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('[SERVER] Failed to start:', error);
  process.exit(1);
});
