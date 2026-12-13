const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const School = require('../models/School');
const mail = require('../services/mail');
const { tokenHash } = require('../services/emailVerification');

test('real database school email verification and membership approval', { skip: !process.env.MONGO_TEST_URI }, async t => {
  const uri = process.env.MONGO_TEST_URI;
  assert.match(new URL(uri).pathname, /\/[a-zA-Z0-9_-]+_test$/);
  const original = Object.fromEntries(['JWT_SECRET', 'REQUIRE_EMAIL_VERIFICATION', 'CLIENT_ORIGIN', 'NODE_ENV'].map(key => [key, process.env[key]]));
  process.env.JWT_SECRET = 'verification-integration-test-only';
  process.env.REQUIRE_EMAIL_VERIFICATION = 'true';
  process.env.CLIENT_ORIGIN = 'http://localhost:3000';
  process.env.NODE_ENV = 'test';
  await mongoose.connect(uri);
  await User.init();
  await School.init();
  const emails = [];
  const originalSend = mail.sendMail;
  mail.sendMail = async message => { emails.push(message); };
  const prefix = crypto.randomUUID();
  const schoolIds = [];
  const app = express();
  app.use(express.json());
  app.use('/api/auth', require('../routes/auth'));
  app.use('/api/school', require('../routes/school'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => {
    mail.sendMail = originalSend;
    await new Promise(resolve => server.close(resolve));
    await User.deleteMany({ schoolId: { $in: schoolIds } });
    await School.deleteMany({ _id: { $in: schoolIds } });
    await mongoose.disconnect();
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const call = async (path, body, expected = 200, token, method = body === undefined ? 'GET' : 'POST', port = server.address().port) => {
    const response = await fetch(`http://127.0.0.1:${port}/api${path}`, {
      method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const data = await response.json();
    assert.equal(response.status, expected, `${method} ${path.replace(/[a-f0-9]{64}/g, '[redacted]')}: ${JSON.stringify(data)}`);
    return data;
  };
  const password = 'SchoolPassword123!';
  const emailFor = suffix => `${prefix}-${suffix}@example.invalid`;
  const linkToken = email => {
    const message = emails.filter(message => message.to === email).at(-1);
    assert.ok(message, 'Verification must be delivered through the configured mail transport');
    return message.text.match(/\/verify-email\/([a-f0-9]{64})/)[1];
  };
  let admin;
  let school;
  await t.test('new administrator registrations disclose no session or codes and consume saved links once across fresh routers', async () => {
    const email = emailFor('admin');
    const registered = await call('/school/create', { schoolName: 'Verified school', adminName: 'Verified Admin', email, password }, 201);
    const stored = await User.findOne({ email }).select('+emailVerificationHash +emailVerificationExpiresAt');
    schoolIds.push(stored.schoolId);
    assert.equal(registered.verificationRequired, true);
    assert.equal(registered.token, undefined);
    assert.equal(registered.school, undefined);
    assert.equal(stored.isEmailVerified, false);
    const token = linkToken(email);
    assert.equal(stored.emailVerificationHash, tokenHash(token));
    assert.notEqual(stored.emailVerificationHash, token);
    assert.equal((await User.findOne({ email }).lean()).emailVerificationHash, undefined);
    await call('/auth/signin', { email, password }, 403);
    const legacy = jwt.sign({ id: stored._id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    await call('/school/me', undefined, 403, legacy);
    const count = emails.length;
    const confirmation = await call('/auth/send-verification', { email, password });
    assert.equal(emails.length, count, 'The persisted cooldown must prevent another send');
    assert.equal((await call('/auth/send-verification', { email: emailFor('missing'), password })).message, confirmation.message);
    assert.equal((await call('/auth/send-verification', { email, password: 'WrongPassword123!' })).message, confirmation.message);
    delete require.cache[require.resolve('../routes/verification')];
    const fresh = express();
    fresh.use(express.json());
    fresh.use('/api/auth', require('../routes/verification'));
    const restarted = fresh.listen(0, '127.0.0.1');
    await new Promise(resolve => restarted.once('listening', resolve));
    try {
      const consume = port => fetch(`http://127.0.0.1:${port}/api/auth/verify-email/${token}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
      });
      const results = await Promise.all([consume(server.address().port), consume(restarted.address().port)]);
      assert.deepEqual(results.map(result => result.status).sort(), [200, 400]);
    } finally { await new Promise(resolve => restarted.close(resolve)); }
    await call(`/auth/verify-email/${token}`, {}, 400);
    admin = await call('/auth/signin', { email, password });
    school = (await call('/school/me', undefined, 200, admin.token)).school;
    assert.ok(school.teacherJoinCode);
    assert.ok((await User.findById(stored._id)).emailVerifiedAt);
    assert.equal((await User.findById(stored._id).select('+emailVerificationHash')).emailVerificationHash, undefined);
  });

  await t.test('email verification never grants membership approval or changes a managed role', async () => {
    for (const order of ['verify-first', 'approve-first']) {
      const email = emailFor(order);
      const joined = await call('/school/join', {
        name: order, email, password, joinCode: school.teacherJoinCode
      }, 201);
      assert.equal(joined.approvalRequired, true);
      assert.equal(joined.verificationRequired, true);
      await call('/auth/signin', { email, password }, 403);
      await call(`/school/people/${joined.user.id}`, { isEmailVerified: true, emailVerificationRequired: false }, 400, admin.token, 'PATCH');
      if (order === 'verify-first') {
        await call(`/auth/verify-email/${linkToken(email)}`, { role: 'admin', isActive: true }, 400);
        await call(`/auth/verify-email/${linkToken(email)}`, {});
        assert.equal((await User.findById(joined.user.id)).isActive, false);
        await call('/auth/signin', { email, password }, 403);
        await call(`/school/people/${joined.user.id}`, { isActive: true }, 200, admin.token, 'PATCH');
      } else {
        await call(`/school/people/${joined.user.id}`, { isActive: true }, 200, admin.token, 'PATCH');
        await call('/auth/signin', { email, password }, 403);
        await call(`/auth/verify-email/${linkToken(email)}`, {});
      }
      assert.equal((await call('/auth/signin', { email, password })).user.role, 'teacher');
    }
    const email = emailFor('parent');
    const parent = await call('/school/people', { name: 'Verified Parent', email, password, role: 'parent' }, 201, admin.token);
    assert.equal(parent.user.isEmailVerified, false);
    await call('/auth/signin', { email, password }, 403);
    await call(`/auth/verify-email/${linkToken(email)}`, { role: 'admin', schoolId: '000000000000000000000000' }, 400);
    await call(`/auth/verify-email/${linkToken(email)}`, {});
    const signedIn = await call('/auth/signin', { email, password });
    assert.equal(signedIn.user.role, 'parent');
    assert.equal(signedIn.user.schoolId, String(school._id));
    await call('/school/people', undefined, 403, signedIn.token);
  });

  await t.test('production cannot bypass verification; failed sends, expiry and resend preserve credential and role boundaries', async () => {
    process.env.NODE_ENV = 'production';
    process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
    process.env.CLIENT_ORIGIN = 'https://school.example.invalid';
    const email = emailFor('delivery');
    mail.sendMail = async () => { const error = new Error('Injected SMTP failure'); error.code = 'ETEST'; throw error; };
    const failed = await call('/school/create', { schoolName: 'Delivery test', adminName: 'Delivery Admin', email, password }, 503);
    const user = await User.findOne({ email }).select('+emailVerificationHash +emailVerificationExpiresAt +emailVerificationRequestedAt');
    schoolIds.push(user.schoolId);
    assert.equal(failed.accountCreated, true);
    assert.equal(failed.verificationRequired, true);
    assert.equal(user.emailVerificationRequired, true);
    assert.equal(user.emailVerificationHash, undefined);
    assert.equal(user.emailVerificationExpiresAt, undefined);
    assert.ok(user.emailVerificationRequestedAt);
    process.env.NODE_ENV = 'test';
    process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
    mail.sendMail = async message => { emails.push(message); };
    await call('/auth/signin', { email, password }, 403);
    await User.updateOne({ _id: user._id }, { $set: { emailVerificationRequestedAt: new Date(Date.now() - 61000) } });
    await call('/auth/send-verification', { email, password });
    const expired = linkToken(email);
    await User.updateOne({ _id: user._id }, { $set: { emailVerificationExpiresAt: new Date(Date.now() - 1), emailVerificationRequestedAt: new Date(Date.now() - 61000) } });
    await call(`/auth/verify-email/${expired}`, {}, 400);
    await call('/auth/send-verification', { email, password });
    const renewed = linkToken(email);
    assert.notEqual(renewed, expired);
    await call(`/auth/verify-email/${expired}`, {}, 400);
    await call(`/auth/verify-email/${renewed}`, {});
    await call('/auth/signin', { email, password });
    assert.equal((await User.findById(user._id)).role, 'admin');
  });
});
