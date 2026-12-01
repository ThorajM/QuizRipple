const nodemailer = require('nodemailer');

const configurationError = () => {
  const error = new Error('Email delivery is not configured. Contact the school administrator.');
  error.status = 503;
  error.code = 'EMAIL_CONFIGURATION';
  return error;
};

const mailFrom = () => {
  const from = process.env.MAIL_FROM || process.env.EMAIL_USER;
  if (!from || !from.includes('@') || /[\r\n]/.test(from)) throw configurationError();
  return from;
};

const createTransport = () => {
  if (!process.env.SMTP_HOST) {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) throw configurationError();
    return nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS } });
  }
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE || (port === 465 ? 'true' : 'false');
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535 ||
      !['true', 'false'].includes(secure) ||
      !!process.env.SMTP_USER !== !!process.env.SMTP_PASS) throw configurationError();
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST, port,
    secure: secure === 'true',
    requireTLS: secure !== 'true' && !!process.env.SMTP_USER,
    ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } } : {})
  });
};

const sendMail = async message => {
  const from = mailFrom();
  return createTransport().sendMail({ ...message, from });
};

module.exports = { createTransport, mailFrom, sendMail };
