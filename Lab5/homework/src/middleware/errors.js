'use strict';

const mongoose = require('mongoose');

function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ success: false, message: `Invalid ${err.path}: ${err.value}` });
  }
  if (err.code === 11000) {
    return res.status(409).json({ success: false, message: 'Duplicate value for a unique field.' });
  }

  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error('[ERROR]', err);

  return res.status(status).json({ success: false, message: err.message || 'Internal server error.' });
}

module.exports = { notFound, errorHandler };
