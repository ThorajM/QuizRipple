const express = require('express');
const bcrypt = require('bcryptjs');
const signToken = require('../services/sessionToken');
const User = require('../models/User');
const School = require('../models/School');
const auth = require('../middleware/auth');
const RevokedToken = require('../models/RevokedToken');

const { rateLimit } = require('express-rate-limit');
const crypto = require('node:crypto');

const router = express.Router();
const unavailableHash = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 12);
const signInLimit = rateLimit({
  windowMs: 15 * 60000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
  skipSuccessfulRequests: true,
  // Apply the same budget behind a proxy, across clients and for unknown addresses.
  keyGenerator: req => crypto.createHash('sha256').update(
    typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
  ).digest('hex'),
  message: { success: false, message: 'Too many sign-in attempts. Wait 15 minutes or reset your password.' }
});
router.use(require('./verification'));
router.use(require('./recovery'));

router.post(['/send-otp', '/verify-otp', '/signup'], (req, res) => {
  res.status(410).json({
    success: false,
    message: 'Standalone account registration is retired. Create or join a school at /school, then verify your email when required.'
  });
});
router.get('/otp-status', (req, res) => {
  res.status(410).json({ success: false, message: 'Standalone OTP registration is retired.' });
});

router.post('/signin', signInLimit, async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password ||
      email.length > 254 || Buffer.byteLength(password) > 4096) {
    return res.status(400).json({ success: false, error: 'validation', message: 'Email and password are required' });
  }
  try {
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    const valid = await bcrypt.compare(password, user?.password || unavailableHash);
    if (!valid || !user) {
      return res.status(401).json({ success: false, message: 'Check your email and password and try again.' });
    }
    if (user.isActive === false) {
      return res.status(403).json({ success: false, message: 'Account is deactivated. Contact your school administrator.' });
    }
    if (user.schoolId) {
      const school = await School.findById(user.schoolId).select('status').lean();
      if (!school || school.status !== 'active') {
        return res.status(403).json({ success: false, message: 'This school is inactive or suspended' });
      }
    }
    if (user.emailVerificationRequired && !user.emailVerifiedAt) {
      return res.status(403).json({ success: false, code: 'EMAIL_VERIFICATION_REQUIRED', message: 'Verify your email address before signing in. Use Verify email on this page to request a new link.' });
    }
    res.json({
      success: true, message: 'Login successful', token: signToken(user),
      user: {
        id: user._id, name: user.name, email: user.email, mobile: user.mobile, dob: user.dob,
        gender: user.gender, avatar: user.avatar, role: user.role || 'independent',
        schoolId: user.schoolId, className: user.className,
        isEmailVerified: user.isEmailVerified || false, emailVerifiedAt: user.emailVerifiedAt,
        emailVerificationRequired: user.emailVerificationRequired,
        totalQuizzes: user.totalQuizzes || 0, averageScore: user.averageScore || 0,
        bestScore: user.bestScore || 0, streak: user.streak || 0, rank: user.rank || 'Beginner'
      }
    });
  } catch (error) {
    console.error('Sign in failed:', error.code || error.name);
    res.status(500).json({ success: false, message: 'Server error during sign in' });
  }
});

router.get('/verify-token', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password').lean();
    if (!user) return res.status(401).json({ success: false, valid: false, message: 'User not found' });
    res.json({ success: true, valid: true, user });
  } catch (error) {
    console.error('Token verification failed:', error.code || error.name);
    res.status(500).json({ success: false, valid: false, message: 'Unable to verify the session' });
  }
});

router.post('/logout', auth, async (req, res) => {
  try {
    await RevokedToken.updateOne(
      { tokenHash: req.tokenHash },
      { $setOnInsert: { expiresAt: new Date(req.user.exp * 1000) } },
      { upsert: true, runValidators: true }
    );
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout failed:', error.code || error.name);
    res.status(500).json({ success: false, message: 'Server error during logout' });
  }
});

module.exports = router;
