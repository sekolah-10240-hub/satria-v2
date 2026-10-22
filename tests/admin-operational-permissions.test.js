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

test('system admin can create/edit locations and deactivate/delete devices within its school', async t => {
  const schoolId = '12345678-1234-1234-1234-123456789012';
  const requests = [];
  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    requests.push({ url: requestUrl, options });
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{ id: 'admin-1', role: 'admin', status: 'aktif', school_id: schoolId }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?')) {
      return new Response(JSON.stringify([{ id: schoolId, status: 'active' }]), { status: 200 });
    }
    return new Response(JSON.stringify([{ id: 'record-1' }]), { status: 200 });
  });

  const operations = [
    { method: 'POST', path: 'locations', body: { nama_lokasi: 'Lokasi ujian' } },
    { method: 'PATCH', path: 'locations?id=eq.location-1', body: { radius_meter: 150 } },
    { method: 'PATCH', path: 'devices?id=eq.device-1', body: { status: 'tidak_aktif' } },
    { method: 'DELETE', path: 'devices?id=eq.device-1&status=eq.tidak_aktif' },
  ];

  for (const operation of operations) {
    const res = response();
    await handler({
      method: operation.method,
      query: { data_path: operation.path },
      headers: { 'x-satria-admin-session': 'valid-session' },
      body: operation.body,
    }, res);
    assert.equal(res.statusCode, 200, `${operation.method} ${operation.path} should succeed`);
    const upstream = requests.at(-1);
    assert.match(upstream.url, new RegExp(`/rest/v1/${operation.path.split('?')[0]}\\?`));
    assert.match(upstream.url, new RegExp(`school_id=eq\\.${schoolId}`));
    if (operation.method === 'POST') {
      assert.equal(JSON.parse(upstream.options.body).school_id, schoolId);
    }
  }
});

test('school admin cannot write locations or devices', async t => {
  t.mock.method(global, 'fetch', async url => {
    const requestUrl = String(url);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{ id: 'admin-1', role: 'school_admin', status: 'aktif', school_id: 'school-1' }]), { status: 200 });
    }
    return new Response(JSON.stringify([{ id: 'school-1', status: 'active' }]), { status: 200 });
  });

  for (const path of ['locations', 'devices?id=eq.device-1']) {
    const res = response();
    await handler({
      method: path === 'locations' ? 'POST' : 'PATCH',
      query: { data_path: path },
      headers: { 'x-satria-admin-session': 'valid-session' },
      body: path === 'locations' ? { nama_lokasi: 'Lokasi ujian' } : { status: 'tidak_aktif' },
    }, res);
    assert.equal(res.statusCode, 403);
  }
});

test('account request schema error points admins to the required migration', () => {
  const { errorResponse } = require('../api/_lib/account-requests');
  const res = response();
  errorResponse(res, new Error('column account_requests.school_id does not exist'));
  assert.equal(res.statusCode, 503);
  assert.match(res.body.error, /migrate-admin-school-role\.sql/);
});
