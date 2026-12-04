'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');

function signToken(user) {
  return jwt.sign({ id: user._id.toString(), type: user.type }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn
  });
}

function readBearer(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  return scheme && scheme.toLowerCase() === 'bearer' && token ? token : null;
}

// Verifies the JWT and loads the user document into req.user.
async function authenticate(req, res, next) {
  const token = readBearer(req);
  if (!token) {
    return res.status(401).json({ success: false, message: 'Missing or malformed Authorization header.' });
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await User.findById(payload.id);
    if (!user) {
      return res.status(401).json({ success: false, message: 'User no longer exists.' });
    }
    req.user = user;
    req.userId = user._id.toString();
    return next();
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
}

// Attaches req.user when a valid token is present but never rejects the request.
async function optionalAuth(req, _res, next) {
  const token = readBearer(req);
  if (token) {
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const user = await User.findById(payload.id);
      if (user) {
        req.user = user;
        req.userId = user._id.toString();
      }
    } catch {
      /* ignore - treated as anonymous */
    }
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.type !== 'admin') {
    return res
      .status(403)
      .json({ success: false, message: 'Forbidden: only admin users can perform this action.' });
  }
  return next();
}

module.exports = { signToken, authenticate, optionalAuth, requireAdmin };
