const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/_lib/admin-data');

test('admin data preflight allows Supabase browser headers and update methods', async () => {
  const res = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    end() { return this; },
  };

  await handler({
    method: 'OPTIONS',
    query: { data_path: 'users?select=*' },
    headers: {
      origin: 'https://satria-admin-panel-beryl.vercel.app',
      'access-control-request-method': 'GET',
      'access-control-request-headers': 'apikey,authorization,x-client-info,x-satria-admin-session',
    },
  }, res);

  assert.equal(res.statusCode, 204);
  const allowedHeaders = res.headers['Access-Control-Allow-Headers'].toLowerCase().split(/,\s*/);
  for (const header of ['apikey', 'authorization', 'x-client-info', 'x-satria-admin-session']) {
    assert.ok(allowedHeaders.includes(header), `CORS must allow ${header}`);
  }
  const allowedMethods = res.headers['Access-Control-Allow-Methods'].toUpperCase().split(/,\s*/);
  assert.ok(allowedMethods.includes('GET'));
  assert.ok(allowedMethods.includes('PATCH'));
});
