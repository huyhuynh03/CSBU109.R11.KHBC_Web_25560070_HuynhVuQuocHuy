'use strict';

const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { ROOMS } = require('../socket');
const Product = require('../models/Product');
const Category = require('../models/Category');

const router = express.Router();

router.use(authenticate);

// GET /api/v1/products?categoryId=<id>
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = {};
    if (req.query.categoryId) query.categoryId = req.query.categoryId;
    if (req.query.status) query.status = req.query.status;

    const products = await Product.find(query)
      .populate('categoryId', 'name')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: products.map((p) => p.toJSON()) });
  })
);

// GET /api/v1/products/:id
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const product = await Product.findById(req.params.id).populate('categoryId', 'name');
    if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });
    res.json({ success: true, data: product.toJSON() });
  })
);

// POST /api/v1/products (admin)
router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { name, categoryId, quantity, price } = req.body || {};
    if (!name || !categoryId || quantity === undefined || price === undefined) {
      return res
        .status(400)
        .json({ success: false, message: 'name, categoryId, quantity and price are required.' });
    }
    if (!(await Category.exists({ _id: categoryId }))) {
      return res.status(400).json({ success: false, message: 'Category does not exist.' });
    }

    const product = await Product.create({ name, categoryId, quantity, price });
    const payload = product.toJSON();

    // Exercises 2 + 3: everyone on the Products page sees the new product.
    const io = req.app.get('io');
    if (io) io.to(ROOMS.PRODUCTS).emit('productUpdated', { product: payload, updatedBy: req.userId });

    res.status(201).json({ success: true, data: payload });
  })
);

// PUT /api/v1/products/:id (admin)
router.put(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const updates = {};
    ['categoryId', 'name', 'quantity', 'price', 'status'].forEach((field) => {
      if (req.body?.[field] !== undefined) updates[field] = req.body[field];
    });

    if (updates.categoryId && !(await Category.exists({ _id: updates.categoryId }))) {
      return res.status(400).json({ success: false, message: 'Category does not exist.' });
    }

    const product = await Product.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });

    // Exercise 2: push the new data to everyone currently on the Products page.
    const payload = product.toJSON();
    const io = req.app.get('io');
    if (io) io.to(ROOMS.PRODUCTS).emit('productUpdated', { product: payload, updatedBy: req.userId });

    res.json({ success: true, message: 'Product updated', data: payload });
  })
);

// DELETE /api/v1/products/:id (admin)
router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });

    // Broadcast a tombstone so other browsers can remove the row without refreshing.
    const io = req.app.get('io');
    if (io) {
      io.to(ROOMS.PRODUCTS).emit('productDeleted', { id: product._id.toString(), updatedBy: req.userId });
    }
    res.json({ success: true, message: 'Product deleted.' });
  })
);

module.exports = router;
