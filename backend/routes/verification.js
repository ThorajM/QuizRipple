const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const User = require('../models/User');
const { sendVerification, tokenHash } = require('../services/emailVerification');
const { fail, schoolError } = require('../services/schoolAccess');

const router = express.Router();
const limiter = rateLimit({
  windowMs: 15 * 60000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { success: false, message: 'Too many verification requests. Try again in 15 minutes.' }
});
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  next();
});
const confirmation = 'If the credentials match an account needing verification, check your email and spam folder. Requests are limited to one per minute.';
router.post('/send-verification', limiter, async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== 'string' || !password || Buffer.byteLength(password) > 4096 ||
      Object.keys(req.body).some(key => !['email', 'password'].includes(key))) {
    fail(400, 'Enter a valid email address and your account password');
  }
  const user = await User.findOne({ email: email.trim().toLowerCase() });
  if (user && await bcrypt.compare(password, user.password)) await sendVerification(user);
  res.json({ success: true, message: confirmation });
});
router.post('/verify-email/:token', limiter, async (req, res) => {
  const { token } = req.params;
  if (req.body !== undefined && (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.body).length)) {
    fail(400, 'Email verification accepts only the link, not account or membership changes');
  }
  if (!/^[a-f0-9]{64}$/.test(token)) fail(400, 'Invalid or expired email verification link');
  const user = await User.findOneAndUpdate({
    emailVerificationHash: tokenHash(token), emailVerificationExpiresAt: { $gt: new Date() }, emailVerifiedAt: null
  }, {
    $set: { isEmailVerified: true, emailVerifiedAt: new Date() },
    $unset: { emailVerificationHash: '', emailVerificationExpiresAt: '' }
  }, { returnDocument: 'after', runValidators: true });
  if (!user) fail(400, 'Invalid, expired or already used email verification link');
  res.json({ success: true, message: 'Email verified. Sign in with your password. School membership still requires administrator approval.' });
});
router.use(schoolError);
module.exports = router;
