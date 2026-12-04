'use strict';

const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const config = require('./config');
const { initSocket, ROOMS } = require('./socket');
const { notFound, errorHandler } = require('./middleware/errors');
const { runInventoryReport } = require('./jobs/dailyInventoryReport');
const { runAutoArchive } = require('./jobs/autoArchiveProducts');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  cors({
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(config.env === 'test' ? 'tiny' : 'dev'));

// Static uploads for the avatar feature.
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Exercise 2 - standalone Socket.IO demo page (same origin, so `io()` just works).
app.use('/demo', express.static(path.join(__dirname, '..', 'public', 'demo')));
app.get('/', (req, res) => res.redirect('/demo/'));

// ---------------------------------------------------------------------------
// Exercise 1 - health endpoint: each call reveals which PM2 worker answered.
// ---------------------------------------------------------------------------
function healthHandler(req, res) {
  res.status(200).json({
    success: true,
    pid: process.pid,
    uptime: process.uptime(),
    instance: process.env.NODE_APP_INSTANCE ?? null,
    time: new Date().toISOString()
  });
}

app.get('/api/v1/health', healthHandler);
// Root-level alias, convenient for a quick load balancer check.
app.get('/health', healthHandler);

// ---------------------------------------------------------------------------
// Exercise 1 - crash demo endpoints (development only).
// ---------------------------------------------------------------------------
if (config.debugRoutes) {
  // A throw inside an Express handler is caught by Express => only a 500,
  // NOT a worker crash. Use /debug/exit to actually kill the worker.
  app.get('/api/v1/debug/throw', (req, res, next) => {
    next(new Error('boom (handled by Express - worker stays alive)'));
  });

  app.get('/api/v1/debug/crash', (req, res) => {
    res.status(200).json({ success: true, message: 'Crashing this worker in 100ms...' });
    setTimeout(() => {
      throw new Error('boom: intentional worker crash for the PM2 restart demo');
    }, 100);
  });

  app.get('/api/v1/debug/exit', (req, res) => {
    res.status(200).json({ success: true, message: 'Calling process.exit(1)...' });
    setTimeout(() => process.exit(1), 100);
  });

  // Exercise 3 - run jobs manually during the class demo.
  app.post('/api/v1/jobs/inventory-report', async (req, res) => {
    try {
      res.json({ success: true, data: await runInventoryReport() });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  });

  app.post('/api/v1/jobs/auto-archive', async (req, res) => {
    try {
      res.json({ success: true, archived: await runAutoArchive() });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  });
}

app.use('/api/v1/auth', require('./routes/auth'));
app.use('/api/v1/categories', require('./routes/categories'));
app.use('/api/v1/products', require('./routes/products'));
app.use('/api/v1/orders', require('./routes/orders'));
app.use('/api/v1/users', require('./routes/users'));

app.use(notFound);
app.use(errorHandler);

// Attach Socket.IO to the HTTP server, NOT to the Express app:
// io(url, { auth: { token } }) and controllers use req.app.get('io').
const httpServer = http.createServer(app);
const io = initSocket(httpServer);
app.set('io', io);
app.set('rooms', ROOMS);

module.exports = { app, httpServer, io };
