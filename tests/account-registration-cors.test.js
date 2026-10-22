const test = require('node:test');
const assert = require('node:assert/strict');

const handler = require('../api/account-requests');

function response() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() { this.ended = true; return this; },
  };
}

test('school registration API accepts browser preflight from Admin Panel', async () => {
  const res = response();
  await handler({
    method: 'OPTIONS',
    headers: { origin: 'https://satria-admin-panel-beryl.vercel.app' },
  }, res);

  assert.equal(res.statusCode, 204);
  assert.equal(res.ended, true);
  assert.equal(res.headers['Access-Control-Allow-Origin'], 'https://satria-admin-panel-beryl.vercel.app');
  assert.match(res.headers['Access-Control-Allow-Methods'], /POST/);
  assert.match(res.headers['Access-Control-Allow-Headers'], /Content-Type/i);
});
