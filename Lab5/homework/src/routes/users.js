'use strict';

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const asyncHandler = require('../middleware/asyncHandler');
const { authenticate } = require('../middleware/auth');
const User = require('../models/User');

const router = express.Router();
router.use(authenticate);

const uploadDir = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPG, PNG and WEBP images are allowed.'));
  }
});

// PUT /api/v1/users/me
router.put(
  '/me',
  asyncHandler(async (req, res) => {
    const { fullName, age, gender } = req.body || {};
    const user = await User.findByIdAndUpdate(
      req.userId,
      { fullName, age, gender },
      { new: true, runValidators: true }
    );
    res.json({ success: true, data: user.toJSON() });
  })
);

// POST /api/v1/users/me/avatar (multipart/form-data, field "avatar")
router.post(
  '/me/avatar',
  upload.single('avatar'),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded.' });
    const avatarUrl = `/uploads/${req.file.filename}`;
    const user = await User.findByIdAndUpdate(req.userId, { avatarUrl }, { new: true });
    res.json({ success: true, data: user.toJSON() });
  })
);

module.exports = router;
