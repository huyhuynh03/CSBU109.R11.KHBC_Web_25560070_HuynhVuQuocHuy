'use strict';

const { startDailyInventoryReportJob, runInventoryReport } = require('./dailyInventoryReport');
const { startAutoArchiveJob, runAutoArchive } = require('./autoArchiveProducts');

/**
 * Under PM2 cluster mode (instances: 4) every worker would otherwise run every
 * cron job 4 times. Only NODE_APP_INSTANCE === 0 starts the schedulers.
 * Real-time features (Socket.IO sticky sessions + shared adapter) are a
 * separate concern, documented in README.md.
 */
function startAllJobs() {
  const instance = process.env.NODE_APP_INSTANCE;
  if (instance !== undefined && instance !== '0') {
    console.log(`[CRON] Worker ${instance}: schedulers disabled (only worker 0 runs them).`);
    return [];
  }

  return [startDailyInventoryReportJob(), startAutoArchiveJob()].filter(Boolean);
}

module.exports = { startAllJobs, runInventoryReport, runAutoArchive };
