'use strict';

require('dotenv').config();
const toBool = (value, fallback = false) => value === undefined || value === '' ? fallback : ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/lab5_homework',
  jwtSecret: process.env.JWT_SECRET || 'change-this-homework-secret',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  mail: { user: process.env.GMAIL_USER || '', pass: process.env.GMAIL_APP_PASSWORD || '', from: process.env.MAIL_FROM || process.env.GMAIL_USER || '' },
  cron: { enabled: toBool(process.env.ENABLE_CRON, true), revenueSchedule: process.env.CRON_REVENUE_SCHEDULE || '0 0 * * *' }
};
config.corsOrigins = config.corsOrigin === '*' ? '*' : config.corsOrigin.split(',').map((o) => o.trim()).filter(Boolean);
module.exports = config;
