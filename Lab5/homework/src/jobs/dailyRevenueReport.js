'use strict';

const cron = require('node-cron');
const config = require('../config');
const Order = require('../models/Order');

async function runDailyRevenueReport(now = new Date()) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const orders = await Order.find({ status: 'completed', createdAt: { $gte: yesterday, $lt: today } }).select('totalAmount');
  const revenue = orders.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);
  const report = { date: yesterday.toISOString().slice(0, 10), completedOrders: orders.length, revenue };
  console.log('[CRON] Daily completed-order revenue report:', report);
  return report;
}

function startDailyRevenueReportJob() {
  if (!config.cron.enabled) { console.log('[CRON] Revenue report disabled.'); return null; }
  if (!cron.validate(config.cron.revenueSchedule)) { console.error('[CRON] Invalid CRON_REVENUE_SCHEDULE:', config.cron.revenueSchedule); return null; }
  const task = cron.schedule(config.cron.revenueSchedule, async () => {
    try { await runDailyRevenueReport(); } catch (err) { console.error('[CRON] Revenue report failed:', err); }
  });
  console.log(`[CRON] Daily revenue report scheduled: ${config.cron.revenueSchedule}`);
  return task;
}
module.exports = { runDailyRevenueReport, startDailyRevenueReportJob };
