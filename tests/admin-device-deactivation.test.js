const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
const handler = require('../api/_lib/admin-data');

function response() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end(value) { this.body = value; return this; },
  };
}

test('system admin without school_id can deactivate a device', async t => {
  const requestedUrls = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    const requestUrl = String(url);
    requestedUrls.push(requestUrl);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{
        user_id: 'admin-1',
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{
        id: 'admin-1',
        role: 'admin',
        status: 'aktif',
        school_id: null,
        school_admin_access: false,
      }]), { status: 200 });
    }
    return new Response(JSON.stringify([{ id: 'device-1', status: 'tidak_aktif' }]), { status: 200 });
  });

  const res = response();
  await handler({
    method: 'PATCH',
    query: { data_path: 'devices?id=eq.device-1&select=id,status' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { status: 'tidak_aktif' },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.match(requestedUrls.at(-1), /\/rest\/v1\/devices\?/);
  assert.doesNotMatch(requestedUrls.at(-1), /school_id=/);
});
