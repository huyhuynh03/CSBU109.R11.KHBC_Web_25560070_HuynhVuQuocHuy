'use strict';

const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { ROOMS } = require('../socket');
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');
const { sendOrderConfirmation, sendStatusUpdate } = require('../mail');
const router = express.Router();
router.use(authenticate);

router.post('/', asyncHandler(async (req, res) => {
  const items = req.body?.items;
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ success: false, message: 'items must be a non-empty array.' });
  const orderItems = [];
  for (const item of items) {
    const product = await Product.findById(item.productId);
    if (!product) return res.status(404).json({ success: false, message: `Product ${item.productId} not found.` });
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) return res.status(400).json({ success: false, message: 'Quantity must be a positive integer.' });
    if (quantity > product.quantity) return res.status(409).json({ success: false, message: `Insufficient stock for ${product.name}.` });
    orderItems.push({ productId: product._id, name: product.name, price: product.price, quantity });
  }
  const totalAmount = orderItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const order = await Order.create({ userId: req.userId, items: orderItems, totalAmount });
  sendOrderConfirmation(req.user, order).catch((err) => console.error('[MAIL] Order confirmation failed:', err.message));
  res.status(201).json({ success: true, data: order.toJSON() });
}));

router.get('/mine', asyncHandler(async (req, res) => {
  const orders = await Order.find({ userId: req.userId }).sort({ createdAt: -1 });
  res.json({ success: true, data: orders.map((o) => o.toJSON()) });
}));

router.get('/', requireAdmin, asyncHandler(async (req, res) => {
  const orders = await Order.find().populate('userId', 'fullName email').sort({ createdAt: -1 });
  res.json({ success: true, data: orders.map((o) => o.toJSON()) });
}));

router.patch('/:id/status', requireAdmin, asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  if (!['pending', 'completed', 'cancelled'].includes(status)) return res.status(400).json({ success: false, message: 'Invalid status.' });
  const order = await Order.findByIdAndUpdate(req.params.id, { status }, { new: true, runValidators: true });
  if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
  const io = req.app.get('io');
  if (io) io.to(ROOMS.user(order.userId.toString())).emit('orderStatusUpdated', { orderId: order._id.toString(), status: order.status });
  const user = await User.findById(order.userId);
  if (user) sendStatusUpdate(user, order).catch((err) => console.error('[MAIL] Status update failed:', err.message));
  res.json({ success: true, data: order.toJSON() });
}));
module.exports = router;
