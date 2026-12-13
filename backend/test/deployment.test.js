const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const crypto = require('node:crypto');
const path = require('node:path');
const mongoose = require('mongoose');

test('production service honors the platform port, database health, frontend CORS and SIGTERM shutdown', {
  skip: !process.env.MONGO_TEST_URI, timeout: 30000
}, async () => {
  const uri = new URL(process.env.MONGO_TEST_URI);
  assert.match(uri.pathname, /^\/[a-zA-Z0-9_-]+_test$/, 'Use a dedicated database ending in _test');
  const database = `schoolsphere_deployment_${crypto.randomBytes(8).toString('hex')}_test`;
  uri.pathname = `/${database}`;
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env, NODE_ENV: 'production', PORT: '0',
      MONGO_URI: uri.href, JWT_SECRET: crypto.randomBytes(32).toString('hex'),
      CLIENT_ORIGIN: 'https://school.example.invalid/'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let connection;
  let logs = '';
  const exited = once(child, 'exit');
  child.stdout.on('data', chunk => { logs += chunk.toString(); });
  child.stderr.on('data', chunk => { logs += chunk.toString(); });
  try {
    const port = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        clearInterval(interval);
        reject(new Error(`Service did not become ready: ${logs}`));
      }, 15000);
      const check = () => {
        const match = logs.match(/Server running on port (\d+)/);
        if (match && logs.includes('MongoDB connected:')) {
          clearTimeout(timeout); clearInterval(interval); resolve(Number(match[1]));
        }
        if (child.exitCode !== null) {
          clearTimeout(timeout); clearInterval(interval); reject(new Error(`Service exited: ${logs}`));
        }
      };
      const interval = setInterval(check, 50);
      timeout.unref();
    });
    const base = `http://127.0.0.1:${port}`;
    const response = await fetch(`${base}/api/health`);
    assert.equal(response.status, 200);
    const health = await response.json();
    assert.equal(health.mongodb, 'Connected');
    assert.equal(health.environment, 'production');
    assert.equal(health.cors_origins, undefined);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-powered-by'), null);
    const local = await fetch(base + '/api/health', { headers: { Origin: 'http://localhost:3000' } });
    assert.equal(local.status, 403);
    const preflight = await fetch(`${base}/api/school/me`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://school.example.invalid', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' }
    });
    assert.equal(preflight.status, 200);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://school.example.invalid');
    const blocked = await fetch(`${base}/api/health`, { headers: { Origin: 'https://not-your-school.example.invalid' } });
    assert.equal(blocked.status, 403);
    child.kill('SIGTERM');
    const [code, signal] = await exited;
    assert.equal(code, 0, logs);
    assert.equal(signal, null);
    assert.match(logs, /MongoDB connection closed/);
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');
      await exited;
    }
    connection = await mongoose.createConnection(uri.href).asPromise();
    try {
      assert.equal(connection.name, database);
      await connection.dropDatabase();
    } finally { await connection.close(); }
  }
});
