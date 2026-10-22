const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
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

function adminFetch(t, role, schoolsHandler) {
  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{ id: 'admin-1', role, status: 'aktif', school_id: role === 'super_admin' ? null : 'school-1' }]), { status: 200 });
    }
    if (requestUrl.includes('/schools')) return schoolsHandler(requestUrl, options);
    throw new Error(`Unexpected upstream request: ${requestUrl}`);
  });
}

function call(method, body) {
  const res = response();
  return handler({
    method,
    query: { type: 'schools' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body,
  }, res).then(() => res);
}

test('Super Admin can create, edit, and delete schools', async t => {
  const requests = [];
  adminFetch(t, 'super_admin', async (url, options) => {
    requests.push({ url, options });
    if (options.method === 'POST') return new Response(JSON.stringify([{ id: 'school-1', name: 'Sekolah Contoh', status: 'active' }]), { status: 201 });
    if (options.method === 'PATCH') return new Response(JSON.stringify([{ id: 'school-1', name: 'Sekolah Dikemas Kini' }]), { status: 200 });
    if (options.method === 'DELETE') return new Response(JSON.stringify([{ id: 'school-1' }]), { status: 200 });
    throw new Error(`Unexpected school method: ${options.method}`);
  });

  const created = await call('POST', { action: 'create', name: '  Sekolah  Contoh  ', registration_no: ' ABC123 ' });
  assert.equal(created.statusCode, 200);
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    name: 'Sekolah  Contoh',
    normalized_name: 'sekolah contoh',
    registration_no: 'ABC123',
    updated_at: JSON.parse(requests[0].options.body).updated_at,
    status: 'active',
  });

  const edited = await call('POST', { action: 'update', id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', name: 'Sekolah Dikemas Kini' });
  assert.equal(edited.statusCode, 200);
  assert.equal(requests[1].options.method, 'PATCH');
  assert.deepEqual(JSON.parse(requests[1].options.body), {
    name: 'Sekolah Dikemas Kini',
    normalized_name: 'sekolah dikemas kini',
    registration_no: null,
    updated_at: JSON.parse(requests[1].options.body).updated_at,
  });

  const deleted = await call('DELETE', { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' });
  assert.equal(deleted.statusCode, 200);
  assert.equal(requests[2].options.method, 'DELETE');
});

test('School deletion is blocked when related records still reference it', async t => {
  adminFetch(t, 'super_admin', async () => new Response(JSON.stringify({
    code: '23503',
    message: 'update or delete on table "schools" violates foreign key constraint',
  }), { status: 409 }));

  const res = response();
  await handler({
    method: 'DELETE',
    query: { type: 'schools' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' },
  }, res);
  assert.equal(res.statusCode, 409);
  assert.match(res.body.error, /masih mempunyai pengguna atau rekod berkaitan/);
});

test('School admins cannot create, edit, or delete schools', async t => {
  const writes = [];
  adminFetch(t, 'school_admin', async (url, options) => {
    if (String(url).includes('/rest/v1/schools') && (!options.method || options.method === 'GET')) {
      return new Response(JSON.stringify([{ id: 'school-1', status: 'active' }]), { status: 200 });
    }
    if (String(url).includes('/rest/v1/schools') && options.method && options.method !== 'GET') writes.push(options.method);
    return new Response(JSON.stringify([]), { status: 200 });
  });

  for (const [method, body] of [
    ['POST', { action: 'create', name: 'Tidak Dibenarkan' }],
    ['POST', { action: 'update', id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', name: 'Tidak Dibenarkan' }],
    ['DELETE', { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' }],
  ]) {
    const res = response();
    await handler({
      method,
      query: { type: 'schools' },
      headers: { 'x-satria-admin-session': 'valid-session' },
      body,
    }, res);
    assert.equal(res.statusCode, 403);
  }
  assert.deepEqual(writes, []);
});
