'use strict';

const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const config = require('./config');

// Room names used across the app.
const ROOMS = {
  PRODUCTS: 'products',
  ADMINS: 'admins',
  user: (userId) => `user:${userId}`
};

/**
 * Exercise 2 - Socket.IO setup:
 *  - JWT handshake authentication (io.use)
 *  - private room per user:  user:<id>
 *  - shared "products" room (join/leave driven by the client)
 *  - shared "admins" room (extended requirement)
 */
function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: config.corsOrigins,
      methods: ['GET', 'POST']
    }
  });

  // Reject the connection unless the client sends a valid JWT: io(url, { auth: { token } })
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) return next(new Error('Authentication failed: token missing'));

      const decoded = jwt.verify(token, config.jwtSecret);
      socket.userId = decoded.id;
      socket.userType = decoded.type;
      return next();
    } catch (err) {
      return next(new Error('Authentication failed: invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(ROOMS.user(socket.userId));
    console.log(`[SOCKET] User ${socket.userId} (${socket.userType}) connected - socket ${socket.id}`);

    // Admins join the shared admins room so they all receive admin-only events
    if (socket.userType === 'admin') socket.join(ROOMS.ADMINS);

    // The client tells us when it opens / leaves the Products page,
    // so updates only go to users who are currently looking at it.
    socket.on('products:join', () => socket.join(ROOMS.PRODUCTS));
    socket.on('products:leave', () => socket.leave(ROOMS.PRODUCTS));

    socket.on('disconnect', (reason) => {
      console.log(`[SOCKET] User ${socket.userId} disconnected (socket ${socket.id}) - ${reason}`);
    });
  });

  return io;
}

module.exports = { initSocket, ROOMS };
