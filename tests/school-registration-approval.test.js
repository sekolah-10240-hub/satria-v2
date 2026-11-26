const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
process.env.ACCOUNT_REQUESTS_ENABLED = 'true';
const handler = require('../api/admin/account-requests');

function response() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() { this.ended = true; return this; },
  };
}

test('Super Admin can read and update the school-registration approval mode', async t => {
  const requests = [];
  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    requests.push({ url: requestUrl, options });
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'super-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{ id: 'super-1', role: 'super_admin', status: 'aktif', school_id: null }]), { status: 200 });
    }
    if (requestUrl.includes('/school_registration_settings?')) {
      if (options.method === 'PATCH') {
        assert.deepEqual(JSON.parse(options.body), {
          require_approval: false,
          updated_at: JSON.parse(options.body).updated_at,
        });
        return new Response(JSON.stringify([{ require_approval: false }]), { status: 200 });
      }
      return new Response(JSON.stringify([{ require_approval: true }]), { status: 200 });
    }
    throw new Error(`Unexpected upstream request: ${requestUrl}`);
  });

  const getResponse = response();
  await handler({
    method: 'GET',
    query: { type: 'registration-mode' },
    headers: { 'x-satria-admin-session': 'valid-session-super-1' },
  }, getResponse);
  assert.equal(getResponse.statusCode, 200);
  assert.deepEqual(getResponse.body, { data: { require_approval: true } });

  const updateResponse = response();
  await handler({
    method: 'POST',
    query: { type: 'registration-mode' },
    headers: { 'x-satria-admin-session': 'valid-session-super-1' },
    body: { require_approval: false },
  }, updateResponse);
  assert.equal(updateResponse.statusCode, 200);
  assert.deepEqual(updateResponse.body, { data: { require_approval: false } });
  assert.equal(requests.at(-1).options.method, 'PATCH');
});

test('school admins cannot change global school-registration approval mode', async t => {
  const writes = [];
  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    if (options.method && options.method !== 'GET') writes.push(requestUrl);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'school-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{ id: 'school-1', role: 'system_admin', status: 'aktif', school_id: 'school-id' }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?')) {
      return new Response(JSON.stringify([{ id: 'school-id', status: 'active' }]), { status: 200 });
    }
    throw new Error(`Unexpected upstream request: ${requestUrl}`);
  });

  const res = response();
  await handler({
    method: 'POST',
    query: { type: 'registration-mode' },
    headers: { 'x-satria-admin-session': 'valid-session-school-2' },
    body: { require_approval: false },
  }, res);
  assert.equal(res.statusCode, 403);
  assert.deepEqual(writes, []);
});

test('legacy review RPC Admin required falls back to school-scoped account approval', async t => {
  const writes = [];
  const requestId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const schoolId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'school-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?select=id,nama,role,status,school_id,school_admin_access')) {
      return new Response(JSON.stringify([{ id: 'school-1', role: 'system_admin', status: 'aktif', school_id: schoolId, school_admin_access: true }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?')) {
      return new Response(JSON.stringify([{ id: schoolId, status: 'active' }]), { status: 200 });
    }
    if (requestUrl.includes('/account_requests?select=id&id=')) {
      return new Response(JSON.stringify([{ id: requestId }]), { status: 200 });
    }
    if (requestUrl.includes('/rpc/review_account_request')) {
      return new Response(JSON.stringify({ error: 'Admin required' }), { status: 200 });
    }
    if (requestUrl.includes('/account_requests?select=id,nama,no_kp,jawatan,telefon,emel,status,school_id')) {
      return new Response(JSON.stringify([{
        id: requestId,
        nama: 'Guru Contoh',
        no_kp: '900101015432',
        jawatan: 'Guru',
        telefon: '0123456789',
        emel: 'guru@example.com',
        status: 'pending',
        school_id: schoolId,
      }]), { status: 200 });
    }
    if (requestUrl.includes('/users?select=id&no_kp=')) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (/\/users\?select=id$/.test(requestUrl) && options.method === 'POST') {
      writes.push({ url: requestUrl, body: JSON.parse(options.body) });
      return new Response(JSON.stringify([{ id: 'new-guru-1' }]), { status: 201 });
    }
    if (requestUrl.includes('/account_requests?id=eq.') && options.method === 'PATCH') {
      writes.push({ url: requestUrl, body: JSON.parse(options.body) });
      return new Response(JSON.stringify([{ id: requestId, status: 'approved' }]), { status: 200 });
    }
    throw new Error(`Unexpected upstream request: ${requestUrl}`);
  });

  const res = response();
  await handler({
    method: 'POST',
    query: {},
    headers: { 'x-satria-admin-session': 'valid-session-school-fallback' },
    body: { id: requestId, decision: 'approved', note: '' },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.status, 'approved');
  assert.equal(writes[0].body.school_id, schoolId);
  assert.equal(writes[0].body.role, 'guru');
  assert.equal(writes[1].body.reviewed_by, 'school-1');
});

test('ordinary school admin cannot access account-request review', async t => {
  const requests = [];
  t.mock.method(global, 'fetch', async url => {
    const requestUrl = String(url);
    requests.push(requestUrl);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'school-admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{
        id: 'school-admin-1',
        role: 'admin_school',
        status: 'aktif',
        school_id: 'school-1',
        school_admin_access: true,
      }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?')) {
      return new Response(JSON.stringify([{ id: 'school-1', status: 'active' }]), { status: 200 });
    }
    throw new Error(`Unexpected upstream request: ${requestUrl}`);
  });

  const res = response();
  await handler({
    method: 'GET',
    query: { status: 'pending' },
    headers: { 'x-satria-admin-session': 'valid-school-admin-session' },
  }, res);

  assert.equal(res.statusCode, 403);
  assert.equal(requests.some(url => url.includes('/account_requests?')), false);
});
