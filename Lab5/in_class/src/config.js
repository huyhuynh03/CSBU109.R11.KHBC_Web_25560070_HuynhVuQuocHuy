'use strict';

require('dotenv').config();

const toBool = (value, fallback = false) => {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/lab5_inclass',
  jwtSecret: process.env.JWT_SECRET || 'lab5-in-class-dev-secret',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  debugRoutes: toBool(process.env.ENABLE_DEBUG_ROUTES, true),

  cron: {
    enabled: toBool(process.env.ENABLE_CRON, true),
    inventorySchedule: process.env.CRON_INVENTORY_SCHEDULE || '0 0 * * *',
    archiveSchedule: process.env.CRON_ARCHIVE_SCHEDULE || '0 * * * *',
    archiveWindowMinutes: Number(process.env.ARCHIVE_WINDOW_MINUTES || 1440)
  }
};

config.corsOrigins =
  config.corsOrigin === '*' ? '*' : config.corsOrigin.split(',').map((o) => o.trim()).filter(Boolean);

module.exports = config;
