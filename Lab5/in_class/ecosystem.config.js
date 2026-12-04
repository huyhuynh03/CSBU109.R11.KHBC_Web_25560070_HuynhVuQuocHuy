'use strict';

module.exports = {
  apps: [
    {
      // Exercise 1: 4 workers in cluster mode.
      name: 'shop-api',
      script: './src/server.js',
      instances: 4,
      exec_mode: 'cluster',
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'development'
      },
      env_production: {
        NODE_ENV: 'production',
        ENABLE_DEBUG_ROUTES: 'false',
        ENABLE_CRON: 'true',
        CRON_INVENTORY_SCHEDULE: '0 0 * * *',
        CRON_ARCHIVE_SCHEDULE: '0 * * * *',
        ARCHIVE_WINDOW_MINUTES: '1440'
      }
    },
    {
      // Exercises 2 & 3: run as a single process.
      // Socket.IO needs sticky sessions and a shared adapter under cluster mode;
      // cron jobs must not run once per worker.
      name: 'shop-api-realtime',
      script: './src/server.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'development'
      }
    }
  ]
};
