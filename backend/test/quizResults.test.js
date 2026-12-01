const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

process.env.JWT_SECRET = 'test-only-secret';
const router = require('../routes/quizResults');
require('../models/RevokedToken').exists = async () => null;
require('../models/User').findById = () => ({ select() { return this; }, lean: async () => ({ _id: userId, authVersion: 0, isActive: true }) });
const QuizResult = mongoose.model('QuizResult');
const userId = '507f1f77bcf86cd799439011';
const token = jwt.sign({ id: userId }, process.env.JWT_SECRET);
const app = express();
app.use('/api/quiz-results', router);

const server = app.listen(0, '127.0.0.1');
after(() => server.close());

test('result history reports additional pages and rejects invalid pagination', async () => {
  let skip;
  let limit;
  QuizResult.find = () => ({
    sort() { return this; },
    skip(value) { skip = value; return this; },
    limit(value) { limit = value; return this; },
    lean() { return Promise.resolve([{ _id: 'result' }]); }
  });
  QuizResult.countDocuments = () => Promise.resolve(25);

  const url = `http://127.0.0.1:${server.address().port}/api/quiz-results/user/${userId}`;
  const headers = { Authorization: `Bearer ${token}` };
  const response = await fetch(`${url}?page=2&limit=12`, { headers });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(skip, 12);
  assert.equal(limit, 12);
  assert.equal(body.totalPages, 3);
  assert.equal(body.hasNextPage, true);

  const last = await fetch(`${url}?page=3&limit=12`, { headers });
  assert.equal((await last.json()).hasNextPage, false);

  for (const query of ['page=0', 'page=1.5', 'limit=0', 'limit=101']) {
    const invalid = await fetch(`${url}?${query}`, { headers });
    assert.equal(invalid.status, 400);
  }
});
