'use strict';

const cron = require('node-cron');
const config = require('../config');
const Product = require('../models/Product');
const Category = require('../models/Category');

/**
 * Exercise 3 - daily inventory report per category.
 * Pipeline: $group by categoryId -> $lookup category name -> $project -> $sort.
 * Uses the MongoDB Aggregation Framework (not JavaScript loops).
 */
async function runInventoryReport() {
  const report = await Product.aggregate([
    {
      $group: {
        _id: '$categoryId',
        totalProducts: { $sum: 1 },
        totalQuantity: { $sum: '$quantity' },
        stockValue: { $sum: { $multiply: ['$price', '$quantity'] } }
      }
    },
    {
      $lookup: {
        from: Category.collection.name,
        localField: '_id',
        foreignField: '_id',
        as: 'category'
      }
    },
    { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        category: { $ifNull: ['$category.name', 'Unknown'] },
        totalProducts: 1,
        totalQuantity: 1,
        stockValue: 1
      }
    },
    { $sort: { category: 1 } }
  ]);

  console.log('[CRON] Inventory by category:');
  console.table(report);
  return report;
}

function startDailyInventoryReportJob() {
  if (!config.cron.enabled) {
    console.log('[CRON] Inventory report disabled (ENABLE_CRON=false).');
    return null;
  }
  if (!cron.validate(config.cron.inventorySchedule)) {
    console.error('[CRON] Invalid CRON_INVENTORY_SCHEDULE:', config.cron.inventorySchedule);
    return null;
  }

  // Each job owns its try/catch: a failure here must never stop auto-archive.
  const task = cron.schedule(config.cron.inventorySchedule, async () => {
    console.log('[CRON] Running inventory report at', new Date().toISOString());
    try {
      await runInventoryReport();
    } catch (error) {
      console.error('[CRON] Inventory report failed:', error.message);
    }
  });

  console.log(`[CRON] Inventory report scheduled: ${config.cron.inventorySchedule}`);
  return task;
}

module.exports = { startDailyInventoryReportJob, runInventoryReport };
