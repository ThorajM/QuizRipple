const { test } = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');
const mail = require('../services/mail');

test('school recovery mail uses configured SMTP and rejects incomplete or unsafe configuration before delivery', async () => {
  const keys = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM', 'EMAIL_USER', 'EMAIL_PASS'];
  const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const originalTransport = nodemailer.createTransport;
  const deliveries = [];
  let configuration;
  nodemailer.createTransport = options => {
    configuration = options;
    return { sendMail: async message => { deliveries.push(message); return { accepted: [message.to] }; } };
  };
  try {
    keys.forEach(key => { delete process.env[key]; });
    process.env.SMTP_HOST = 'smtp.example.invalid';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_SECURE = 'false';
    process.env.SMTP_USER = 'smtp-test-user';
    process.env.SMTP_PASS = 'smtp-test-password';
    process.env.MAIL_FROM = 'SchoolSphere <school@example.invalid>';
    await mail.sendMail({ to: 'recipient@example.invalid', subject: 'Test', text: 'Test only' });
    assert.equal(configuration.host, 'smtp.example.invalid');
    assert.equal(configuration.port, 587);
    assert.equal(configuration.secure, false);
    assert.equal(configuration.requireTLS, true);
    assert.equal(configuration.auth.user, 'smtp-test-user');
    assert.equal(deliveries[0].from, process.env.MAIL_FROM);
    for (const [key, invalid] of [['SMTP_PORT', '0'], ['SMTP_SECURE', 'yes'], ['SMTP_PASS', ''], ['MAIL_FROM', 'sender@example.invalid\r\nBcc: other@example.invalid']]) {
      const previous = process.env[key];
      process.env[key] = invalid;
      await assert.rejects(mail.sendMail({ to: 'recipient@example.invalid' }), error => error.status === 503);
      process.env[key] = previous;
    }
    assert.equal(deliveries.length, 1);
    process.env.SMTP_PORT = '465';
    process.env.SMTP_SECURE = '';
    await mail.sendMail({ to: 'recipient@example.invalid' });
    assert.equal(configuration.secure, true);
    delete process.env.SMTP_HOST;
    process.env.EMAIL_USER = 'school@example.invalid';
    process.env.EMAIL_PASS = 'gmail-test-password';
    await mail.sendMail({ to: 'recipient@example.invalid', text: 'Gmail fallback test' });
    assert.equal(configuration.service, 'gmail');
    assert.equal(deliveries.length, 3);
  } finally {
    nodemailer.createTransport = originalTransport;
    for (const key of keys) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
});
