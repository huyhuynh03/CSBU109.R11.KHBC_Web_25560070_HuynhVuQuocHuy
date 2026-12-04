# Lab 5 Homework – ShopAdmin Backend

Backend for the provided ShopAdmin UI. The UI files (`app.js`, `index.html`, `style.css`, `config.js`) are intentionally unchanged.

## Setup (Windows)

1. Install Node.js 18+ and start MongoDB.
2. In `homework`, run `npm install`.
3. Copy `.env.example` to `.env` and set `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `GMAIL_USER`, and `GMAIL_APP_PASSWORD`.
4. Configure the same Google OAuth client ID in `../homework/config.js`; allow the Live Server origin (commonly `http://127.0.0.1:5500`) in Authorized JavaScript origins.
5. `npm run seed`, then `npm start`.
6. Open `index.html` using Live Server. API defaults to `http://localhost:4000/api/v1`.

Seed users: `admin@example.com` / `admin123` and `user@example.com` / `user123`. Change or remove these demo credentials before deployment. Set a non-default JWT secret and never commit `.env`.

## Features

- Email/password auth and Google ID-token verification (`POST /auth/google`); verified matching email links Google to the existing account, preserving the same JWT.
- Authenticated Users/Categories/Products APIs; only admins can mutate catalog data.
- Orders are priced from server-side product data; `POST /orders`, `GET /orders/mine`, admin `GET /orders`, and admin `PATCH /orders/:id/status`.
- Socket.IO validates JWTs and puts each client in `user:<id>`; status changes emit `orderStatusUpdated` to that user's room.
- Gmail SMTP confirmation and status emails. Without Gmail env settings the server logs a warning and continues; configure a Google App Password to send.
- Daily revenue job sums completed orders created in the previous calendar day. Default is midnight (`0 0 * * *`); use `CRON_REVENUE_SCHEDULE=* * * * *` temporarily for the demo. Admin manual run: `POST /api/v1/jobs/daily-revenue-report`.

## API paths

All API paths are under `/api/v1`. Auth: `/auth/register`, `/auth/login`, `/auth/google`, `/auth/me`; catalog: `/categories`, `/products`; orders: `/orders`, `/orders/mine`, `/orders/:id/status`; profile: `/users/me`, `/users/me/avatar`.

Run backend commands from the `homework` directory. MongoDB URI, mail settings, and cron schedule are configured in `.env`.
