'use strict';

const express = require('express');
const { OAuth2Client } = require('google-auth-library');
const asyncHandler = require('../middleware/asyncHandler');
const { authenticate, signToken } = require('../middleware/auth');
const User = require('../models/User');
const config = require('../config');

const router = express.Router();
const googleClient = new OAuth2Client(config.googleClientId || undefined);

router.post('/register', asyncHandler(async (req, res) => {
  const { fullName, email, password, age, gender } = req.body || {};
  if (!fullName || !email || !password) return res.status(400).json({ success: false, message: 'fullName, email and password are required.' });
  if (await User.findOne({ email: String(email).toLowerCase() })) return res.status(409).json({ success: false, message: 'Email is already registered.' });
  const user = await User.create({ fullName, email, password, age, gender, type: 'normal' });
  res.status(201).json({ success: true, data: user.toJSON() });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ success: false, message: 'email and password are required.' });
  const user = await User.findOne({ email: String(email).toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) return res.status(401).json({ success: false, message: 'Invalid email or password.' });
  res.json({ success: true, data: { token: signToken(user), user: user.toJSON() } });
}));

router.post('/google', asyncHandler(async (req, res) => {
  const { idToken } = req.body || {};
  if (!idToken) return res.status(400).json({ success: false, message: 'idToken is required.' });
  if (!config.googleClientId) return res.status(503).json({ success: false, message: 'Google Sign-In is not configured on this server.' });
  const ticket = await googleClient.verifyIdToken({ idToken, audience: config.googleClientId });
  const claims = ticket.getPayload();
  if (!claims?.email || !claims.email_verified) return res.status(401).json({ success: false, message: 'Google account email is not verified.' });

  let user = await User.findOne({ email: claims.email.toLowerCase() }).select('+password');
  if (user) {
    if (user.googleId && user.googleId !== claims.sub) return res.status(409).json({ success: false, message: 'Email is linked to a different Google account.' });
    if (!user.googleId) {
      user.googleId = claims.sub;
      if (!user.password) user.password = require('crypto').randomBytes(32).toString('hex');
      await user.save();
    }
  } else {
    user = await User.create({ fullName: claims.name || claims.email.split('@')[0], email: claims.email, googleId: claims.sub, password: require('crypto').randomBytes(32).toString('hex'), avatarUrl: claims.picture || '' });
  }
  res.json({ success: true, data: { token: signToken(user), user: user.toJSON() } });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => res.json({ success: true, data: req.user.toJSON() })));
module.exports = router;
