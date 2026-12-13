const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('../models/User');
const mail = require('../services/mail');
const { fail, schoolError } = require('../services/schoolAccess');
const { applicationOrigin } = require('../services/emailVerification');

const router = express.Router();
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  next();
});
const hash = token => crypto.createHash('sha256').update(token).digest('hex');
const genericMessage = 'If an active account exists, check your email and spam folder for reset instructions. Requests are limited to one per minute.';
const emailAddress = value => {
  if (typeof value !== 'string' || value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) fail(400, 'Enter a valid email address');
  return value.trim().toLowerCase();
};

router.post('/forgot-password', async (req, res) => {
  const email = emailAddress(req.body?.email);
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const user = await User.findOneAndUpdate({
    email, isActive: { $ne: false },
    $or: [{ passwordResetRequestedAt: null }, { passwordResetRequestedAt: { $lte: new Date(now.getTime() - 60000) } }]
  }, { $set: { passwordResetHash: hash(token), passwordResetExpiresAt: new Date(now.getTime() + 3600000), passwordResetRequestedAt: now } },
  { returnDocument: 'after', runValidators: true });
  if (!user) return res.json({ success: true, message: genericMessage });
  try {
    const link = new URL(`/reset-password/${token}`, applicationOrigin()).href;
    await mail.sendMail({
      to: user.email,
      subject: 'Reset your SchoolSphere password',
      text: `Reset your SchoolSphere password using this single-use link:\n${link}\n\nIt expires in one hour. All existing sessions will be signed out after the password changes. If you did not request this, ignore this email.`,
      html: `<h1>SchoolSphere password reset</h1><p>Use this single-use link to reset your password:</p><p><a href="${link}">Reset password</a></p><p>The link expires in one hour. Existing sessions will be signed out after the password changes. If you did not request this, ignore this email.</p>`
    });
  } catch (error) {
    await User.updateOne({ _id: user._id, passwordResetHash: hash(token) }, { $unset: { passwordResetHash: '', passwordResetExpiresAt: '' } });
    console.error('Password recovery email delivery failed:', error.code || error.status || 'EMAIL_DELIVERY');
    fail(503, 'Unable to send recovery email. Try again after one minute or contact the school administrator.');
  }
  res.json({ success: true, message: genericMessage });
});

router.post(['/reset-password', '/reset-password/:token'], async (req, res) => {
  const token = req.params.token ?? req.body?.token;
  const password = req.body?.newPassword;
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) fail(400, 'Invalid or expired reset link');
  if (typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password) > 72) {
    fail(400, 'Password must contain at least 6 characters and at most 72 UTF-8 bytes');
  }
  const filter = { passwordResetHash: hash(token), passwordResetExpiresAt: { $gt: new Date() }, isActive: { $ne: false } };
  if (!await User.exists(filter)) fail(400, 'Invalid or expired reset link');
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.findOneAndUpdate({ ...filter, passwordResetExpiresAt: { $gt: new Date() } }, {
    $set: { password: passwordHash }, $inc: { authVersion: 1 },
    $unset: { passwordResetHash: '', passwordResetExpiresAt: '' }
  }, { returnDocument: 'after', runValidators: true });
  if (!user) fail(400, 'Invalid, expired or already used reset link');
  const verificationRequired = Boolean(user.emailVerificationRequired && !user.emailVerifiedAt);
  res.json({ success: true, verificationRequired, message: verificationRequired
    ? 'Password saved. Verify your email with your new password to finish setup.'
    : 'Password reset successful. Sign in with your new password. Previous sessions are signed out.' });
});

router.use(schoolError);
module.exports = router;
