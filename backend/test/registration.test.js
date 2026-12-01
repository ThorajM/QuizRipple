const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const app = express();
app.use(express.json());
app.use('/api/auth', require('../routes/auth'));
const server = app.listen(0, '127.0.0.1');
after(() => server.close());

test('retired standalone OTP endpoints neither register accounts nor expose pending identities', async () => {
  const url = `http://127.0.0.1:${server.address().port}/api/auth`;
  for (const path of ['/send-otp', '/verify-otp', '/signup', '/otp-status']) {
    const response = await fetch(`${url}${path}`, {
      method: path === '/otp-status' ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      ...(path === '/otp-status' ? {} : { body: JSON.stringify({ email: 'retired@example.invalid', password: 'TestPassword123!', otp: '123456' }) })
    });
    assert.equal(response.status, 410);
    const data = await response.json();
    assert.equal(data.success, false);
    assert.equal(data.token, undefined);
    assert.equal(data.data, undefined);
  }
});
