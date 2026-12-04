'use strict';

const nodemailer = require('nodemailer');
const config = require('./config');

let transporter;
function getTransporter() {
  if (!config.mail.user || !config.mail.pass) return null;
  if (!transporter) transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: config.mail.user, pass: config.mail.pass } });
  return transporter;
}

async function sendMail({ to, subject, text, html }) {
  const mailer = getTransporter();
  if (!mailer) {
    console.warn(`[MAIL] Not sent to ${to}: configure GMAIL_USER and GMAIL_APP_PASSWORD.`);
    return null;
  }
  return mailer.sendMail({ from: config.mail.from, to, subject, text, html });
}

async function sendOrderConfirmation(user, order) {
  const lines = order.items.map((item) => `- ${item.quantity} x ${item.name} @ ${item.price} = ${item.quantity * item.price}`).join('\n');
  return sendMail({ to: user.email, subject: `Order confirmation ${order._id}`, text: `Hello ${user.fullName},\n\nYour order has been placed.\n${lines}\nTotal: ${order.totalAmount}\nStatus: ${order.status}` });
}

async function sendStatusUpdate(user, order) {
  return sendMail({ to: user.email, subject: `Order status update ${order._id}`, text: `Hello ${user.fullName},\n\nYour order status is now: ${order.status}.\nOrder total: ${order.totalAmount}` });
}

module.exports = { sendMail, sendOrderConfirmation, sendStatusUpdate };
