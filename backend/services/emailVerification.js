const crypto = require('crypto');
const User = require('../models/User');
const mail = require('./mail');
const { fail } = require('./schoolAccess');

const verificationRequired = () => {
  const configured = process.env.REQUIRE_EMAIL_VERIFICATION;
  if (configured !== undefined && !['true', 'false'].includes(configured)) {
    fail(503, 'REQUIRE_EMAIL_VERIFICATION must be true or false');
  }
  return process.env.NODE_ENV === 'production' || configured === 'true';
};
const tokenHash = token => crypto.createHash('sha256').update(token).digest('hex');
const applicationOrigin = () => {
  let origin;
  // The original Render service predates the CLIENT_ORIGIN setting.
  const fallback = process.env.RENDER_EXTERNAL_HOSTNAME === 'quizripple.onrender.com'
    ? 'https://quiz-ripple.vercel.app' : 'http://localhost:3000';
  try { origin = new URL(process.env.CLIENT_ORIGIN || fallback); }
  catch { fail(503, 'The application email URL is not configured correctly'); }
  if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password ||
      (process.env.NODE_ENV === 'production' && origin.protocol !== 'https:')) {
    fail(503, 'The application email URL is not configured correctly');
  }
  return origin.origin;
};

async function sendVerification(user) {
  const now = new Date();
  const token = crypto.randomBytes(32).toString('hex');
  const hash = tokenHash(token);
  const reserved = await User.findOneAndUpdate({
    _id: user._id, email: user.email, emailVerifiedAt: null,
    $or: [{ emailVerificationRequestedAt: null }, { emailVerificationRequestedAt: { $lte: new Date(now.getTime() - 60000) } }]
  }, { $set: { emailVerificationHash: hash, emailVerificationExpiresAt: new Date(now.getTime() + 86400000), emailVerificationRequestedAt: now } },
  { returnDocument: 'after', runValidators: true });
  if (!reserved) return;
  try {
    const link = new URL(`/verify-email/${token}`, applicationOrigin()).href;
    await mail.sendMail({
      to: user.email,
      subject: 'Verify your SchoolSphere email address',
      text: `Verify your SchoolSphere email address with this single-use link:\n${link}\n\nIt expires in 24 hours. Verification does not approve school membership or grant a role. If you did not request this, ignore this email.`,
      html: `<h1>SchoolSphere email verification</h1><p><a href="${link}">Verify email address</a></p><p>This single-use link expires in 24 hours. Verification does not approve school membership or grant a role. Ignore this email if you did not request it.</p>`
    });
  } catch (error) {
    await User.updateOne({ _id: user._id, emailVerificationHash: hash }, {
      $unset: { emailVerificationHash: '', emailVerificationExpiresAt: '' }
    });
    console.error('Email verification delivery failed:', error.code || error.status || 'EMAIL_DELIVERY');
    fail(503, 'Unable to send verification email. Wait one minute and retry, or contact the school administrator.');
  }
}

module.exports = { verificationRequired, tokenHash, applicationOrigin, sendVerification };
