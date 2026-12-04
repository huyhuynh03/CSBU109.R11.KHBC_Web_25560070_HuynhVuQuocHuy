'use strict';

const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const { authenticate, signToken } = require('../middleware/auth');
const User = require('../models/User');

const router = express.Router();

// POST /api/v1/auth/register
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const { fullName, email, password, age, gender, type } = req.body || {};
    if (!fullName || !email || !password) {
      return res
        .status(400)
        .json({ success: false, message: 'fullName, email and password are required.' });
    }

    const exists = await User.findOne({ email: String(email).toLowerCase() });
    if (exists) {
      return res.status(409).json({ success: false, message: 'Email is already registered.' });
    }

    const user = await User.create({
      fullName,
      email,
      password,
      age,
      gender,
      // Only allow self-service admin creation in development, so the demo is easy to seed.
      type: type === 'admin' && process.env.NODE_ENV !== 'production' ? 'admin' : 'normal'
    });

    // Exercise 2 (extended): notify every connected admin.
    // Normal users are NOT in the "admins" room, so they never receive this event.
    const io = req.app.get('io');
    if (io) {
      io.to('admins').emit('newUserRegistered', {
        id: user._id.toString(),
        fullName: user.fullName,
        email: user.email,
        type: user.type
      });
    }

    return res.status(201).json({ success: true, data: user.toJSON() });
  })
);

// POST /api/v1/auth/login
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'email and password are required.' });
    }

    const user = await User.findOne({ email: String(email).toLowerCase() }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const token = signToken(user);
    return res.json({ success: true, data: { token, user: user.toJSON() } });
  })
);

// GET /api/v1/auth/me
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: req.user.toJSON() });
  })
);

module.exports = router;
