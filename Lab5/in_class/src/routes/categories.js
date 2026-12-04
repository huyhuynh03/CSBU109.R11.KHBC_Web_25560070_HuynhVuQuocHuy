'use strict';

const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const { authenticate, requireAdmin } = require('../middleware/auth');
const Category = require('../models/Category');
const Product = require('../models/Product');

const router = express.Router();

router.use(authenticate);

// GET /api/v1/categories
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const categories = await Category.find().sort({ name: 1 });
    res.json({ success: true, data: categories.map((c) => c.toJSON()) });
  })
);

// POST /api/v1/categories (admin)
router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { name } = req.body || {};
    if (!name) return res.status(400).json({ success: false, message: 'name is required.' });
    const category = await Category.create({ name });
    res.status(201).json({ success: true, data: category.toJSON() });
  })
);

// PUT /api/v1/categories/:id (admin)
router.put(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const category = await Category.findByIdAndUpdate(req.params.id, { name: req.body?.name }, { new: true });
    if (!category) return res.status(404).json({ success: false, message: 'Category not found.' });
    res.json({ success: true, data: category.toJSON() });
  })
);

// DELETE /api/v1/categories/:id (admin)
router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const used = await Product.countDocuments({ categoryId: req.params.id });
    if (used > 0) {
      return res
        .status(409)
        .json({ success: false, message: 'Category still has products. Move or delete them first.' });
    }
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found.' });
    res.json({ success: true, message: 'Category deleted.' });
  })
);

module.exports = router;
