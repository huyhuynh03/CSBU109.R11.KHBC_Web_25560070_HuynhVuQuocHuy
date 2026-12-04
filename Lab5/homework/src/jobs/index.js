'use strict';
const { startDailyRevenueReportJob, runDailyRevenueReport } = require('./dailyRevenueReport');
function startAllJobs() {
  if (process.env.NODE_APP_INSTANCE && process.env.NODE_APP_INSTANCE !== '0') return [];
  return [startDailyRevenueReportJob()].filter(Boolean);
}
module.exports = { startAllJobs, runDailyRevenueReport };
