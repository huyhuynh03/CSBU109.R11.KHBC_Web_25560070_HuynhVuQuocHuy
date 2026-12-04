'use strict';
const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const config = require('./config');
const { initSocket, ROOMS } = require('./socket');
const { notFound, errorHandler } = require('./middleware/errors');
const { runDailyRevenueReport } = require('./jobs/dailyRevenueReport');

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: config.corsOrigins, credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(config.env === 'test' ? 'tiny' : 'dev'));
const uploadDir = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
app.use('/uploads', express.static(uploadDir));
app.get('/api/v1/health', (_req, res) => res.json({ success: true, time: new Date().toISOString() }));
app.post('/api/v1/jobs/daily-revenue-report', require('./middleware/auth').authenticate, require('./middleware/auth').requireAdmin, async (req, res, next) => {
  try { res.json({ success: true, data: await runDailyRevenueReport() }); } catch (err) { next(err); }
});
app.use('/api/v1/auth', require('./routes/auth'));
app.use('/api/v1/categories', require('./routes/categories'));
app.use('/api/v1/products', require('./routes/products'));
app.use('/api/v1/orders', require('./routes/orders'));
app.use('/api/v1/users', require('./routes/users'));
app.use(notFound);
app.use(errorHandler);
const httpServer = http.createServer(app);
const io = initSocket(httpServer);
app.set('io', io);
app.set('rooms', ROOMS);
module.exports = { app, httpServer, io };
