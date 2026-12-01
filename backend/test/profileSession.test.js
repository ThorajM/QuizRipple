const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RevokedToken = require('../models/RevokedToken');

test('a session-verification database outage is unavailable, not an invalid credential response', async () => {
  const originalFind = User.findById;
  const originalRevoked = RevokedToken.exists;
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'profile-session-test-only';
  const user = { _id: '000000000000000000000001', role: 'parent', authVersion: 0, isActive: true };
  let queries = 0;
  User.findById = () => ({ select: () => ({ lean: async () => {
    queries += 1;
    if (queries === 1) return user;
    const error = new Error('Injected database outage');
    error.code = 'ETEST';
    throw error;
  } }) });
  RevokedToken.exists = async () => false;
  const app = express();
  app.use('/api/user', require('../routes/profile'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const token = jwt.sign({ id: user._id, authVersion: 0 }, process.env.JWT_SECRET);
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/user/verify-token`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(response.status, 503);
    assert.match((await response.json()).message, /temporarily unavailable/);
  } finally {
    await new Promise(resolve => server.close(resolve));
    User.findById = originalFind;
    RevokedToken.exists = originalRevoked;
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  }
});
