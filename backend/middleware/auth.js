const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const RevokedToken = require('../models/RevokedToken');
const User = require('../models/User');

const auth = async (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  try {
    
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'No token, authorization denied'
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
  } catch (error) {
    console.error('Auth middleware error:', error);
    return res.status(401).json({
      success: false,
      message: 'Token is not valid'
    });
  }
  try {
    req.tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    if (await RevokedToken.exists({ tokenHash: req.tokenHash })) {
      return res.status(401).json({ success: false, message: 'Session has been signed out' });
    }
    if (typeof req.user.id !== 'string' || !/^[a-f0-9]{24}$/i.test(req.user.id)) {
      return res.status(401).json({ success: false, message: 'Token user is invalid' });
    }
    const user = req.currentUser || await User.findById(req.user.id)
      .select('name email role staffAccess schoolId className isEmailVerified emailVerifiedAt emailVerificationRequired isActive authVersion').lean();
    if (!user || (req.user.authVersion ?? 0) !== (user.authVersion ?? 0)) {
      return res.status(401).json({ success: false, message: 'Session expired. Sign in again.' });
    }
    if (user.isActive === false) return res.status(403).json({ success: false, message: 'Account is deactivated. Contact your school administrator.' });
    if (user.emailVerificationRequired && !user.emailVerifiedAt) {
      return res.status(403).json({ success: false, code: 'EMAIL_VERIFICATION_REQUIRED', message: 'Email verification is required. Request a verification link and sign in again.' });
    }
    req.currentUser = user;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = auth;
