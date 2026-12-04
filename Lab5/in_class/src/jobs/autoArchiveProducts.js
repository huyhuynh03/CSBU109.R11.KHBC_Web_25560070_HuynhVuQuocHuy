'use strict';

const cron = require('node-cron');
const config = require('../config');
const Product = require('../models/Product');

const MINUTE = 60 * 1000;

/**
 * Extended requirement of Exercise 3.
 * Archive active (or legacy, status-less) products with quantity === 0 that
 * have not been updated for ARCHIVE_WINDOW_MINUTES (1440 = 24 hours).
 */
async function runAutoArchive() {
  const cutoff = new Date(Date.now() - config.cron.archiveWindowMinutes * MINUTE);

  const result = await Product.updateMany(
    {
      status: { $ne: 'archived' }, // legacy documents have no status field
      quantity: 0,
      updatedAt: { $lt: cutoff }
    },
    { $set: { status: 'archived' } },
    { runValidators: true }
  );

  // Log the count even when the answer is zero (a silent job is hard to debug).
  console.log(`[CRON] Auto-archive: ${result.modifiedCount} product(s) archived.`);
  return result.modifiedCount;
}

function startAutoArchiveJob() {
  if (!config.cron.enabled) {
    console.log('[CRON] Auto-archive disabled (ENABLE_CRON=false).');
    return null;
  }
  if (!cron.validate(config.cron.archiveSchedule)) {
    console.error('[CRON] Invalid CRON_ARCHIVE_SCHEDULE:', config.cron.archiveSchedule);
    return null;
  }

  // Independent try/catch: this job keeps running even if inventory reporting fails.
  const task = cron.schedule(config.cron.archiveSchedule, async () => {
    console.log('[CRON] Running auto-archive at', new Date().toISOString());
    try {
      await runAutoArchive();
    } catch (error) {
      console.error('[CRON] Auto-archive failed:', error.message);
    }
  });

  console.log(
    `[CRON] Auto-archive scheduled: ${config.cron.archiveSchedule} (window ${config.cron.archiveWindowMinutes} min)`
  );
  return task;
}

module.exports = { startAutoArchiveJob, runAutoArchive };
