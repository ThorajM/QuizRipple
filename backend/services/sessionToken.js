const jwt = require('jsonwebtoken');
const crypto = require('crypto');

module.exports = user => jwt.sign(
  { id: user._id, role: user.role, schoolId: user.schoolId, authVersion: user.authVersion ?? 0 },
  process.env.JWT_SECRET,
  { expiresIn: '7d', jwtid: crypto.randomUUID() }
);
