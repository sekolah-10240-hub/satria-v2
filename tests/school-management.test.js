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
    if (!options.method || options.method === 'GET') return new Response(JSON.stringify([{ id: 'school-1', status: 'active' }]), { status: 200 });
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
  assert.equal(requests[3].options.method, 'DELETE');
});

test('School deletion is blocked when related records still reference it', async t => {
  adminFetch(t, 'super_admin', async (_url, options) => {
    if (!options.method || options.method === 'GET') return new Response(JSON.stringify([{ id: 'school-1', status: 'active' }]), { status: 200 });
    return new Response(JSON.stringify({
      code: '23503',
      message: 'update or delete on table "schools" violates foreign key constraint',
    }), { status: 409 });
  });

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

test('Rejected and suspended schools cannot use the legacy direct-delete route', async t => {
  for (const status of ['rejected', 'suspended']) {
    const methods = [];
    adminFetch(t, 'super_admin', async (_url, options) => {
      methods.push(options.method || 'GET');
      return new Response(JSON.stringify([{ id: 'school-1', status }]), { status: 200 });
    });

    const res = await call('DELETE', { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' });
    assert.equal(res.statusCode, 409);
    assert.match(res.body.error, /pemadaman sekolah dan semua data/);
    assert.deepEqual(methods, ['GET']);
  }
});

test('Super Admin can archive and restore schools without deleting their data', async t => {
  const requests = [];
  adminFetch(t, 'super_admin', async (_url, options) => {
    requests.push(options);
    if (!options.method || options.method === 'GET') {
      const status = requests.length === 1 ? 'active' : 'archived';
      return new Response(JSON.stringify([{ id: 'school-1', status }]), { status: 200 });
    }
    const updated = JSON.parse(options.body);
    return new Response(JSON.stringify([{
      id: 'school-1',
      status: updated.status,
    }]), { status: 200 });
  });

  const archived = await call('POST', { action: 'archive', id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' });
  assert.equal(archived.statusCode, 200);
  assert.equal(archived.body.data.status, 'archived');
  assert.equal(requests[1].method, 'PATCH');
  assert.match(requests[1].body, /"status":"archived"/);

  const restored = await call('POST', { action: 'restore', id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' });
  assert.equal(restored.statusCode, 200);
  assert.equal(restored.body.data.status, 'active');
  assert.equal(requests[3].method, 'PATCH');
  assert.match(requests[3].body, /"status":"active"/);
});

test('School archive action rejects non-archivable school statuses', async t => {
  const writeMethods = [];
  adminFetch(t, 'super_admin', async (_url, options) => {
    if (!options.method || options.method === 'GET') {
      return new Response(JSON.stringify([{ id: 'school-1', status: 'rejected' }]), { status: 200 });
    }
    writeMethods.push(options.method);
    return new Response(JSON.stringify([]), { status: 200 });
  });

  const res = await call('POST', { action: 'archive', id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' });
  assert.equal(res.statusCode, 409);
  assert.match(res.body.error, /Hanya sekolah aktif atau digantung/);
  assert.deepEqual(writeMethods, []);
});

test('Archived schools must be restored before deletion', async t => {
  const methods = [];
  adminFetch(t, 'super_admin', async (_url, options) => {
    methods.push(options.method || 'GET');
    return new Response(JSON.stringify([{ id: 'school-1', status: 'archived' }]), { status: 200 });
  });

  const res = await call('DELETE', { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' });
  assert.equal(res.statusCode, 409);
  assert.match(res.body.error, /Pulihkan sekolah daripada arkib/);
  assert.deepEqual(methods, ['GET']);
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
    ['POST', { action: 'archive', id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' }],
    ['POST', { action: 'restore', id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' }],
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

test('Super Admin permanently deletes rejected school data through the guarded RPC', async t => {
  let rpcRequest;
  const storageRequests = [];
  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{ id: 'admin-1', role: 'super_admin', status: 'aktif', school_id: null }]), { status: 200 });
    }
    if (requestUrl.includes('/rpc/delete_rejected_school')) {
      rpcRequest = { url: requestUrl, options };
      return new Response(JSON.stringify({
        school_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        school_name: 'Sekolah Ditolak',
        deleted_users: 2,
        deleted_records: 18,
        deleted_user_ids: ['user-1'],
      }), { status: 200 });
    }
    if (requestUrl.endsWith('/storage/v1/object/list/selfies')) {
      storageRequests.push({ url: requestUrl, options });
      return new Response(JSON.stringify([{ name: '1700000000000.jpg', id: 'object-1' }]), { status: 200 });
    }
    if (requestUrl.endsWith('/storage/v1/object/selfies')) {
      storageRequests.push({ url: requestUrl, options });
      return new Response(JSON.stringify({}), { status: 200 });
    }
    throw new Error(`Unexpected upstream request: ${requestUrl}`);
  });

  const res = await call('POST', {
    action: 'delete-rejected',
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    confirm_name: 'Sekolah Ditolak',
  });
  assert.equal(res.statusCode, 200);
  assert.match(rpcRequest.url, /\/rpc\/delete_rejected_school$/);
  assert.deepEqual(JSON.parse(rpcRequest.options.body), {
    p_school_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    p_admin: 'admin-1',
    p_session_token: 'valid-session',
    p_confirm_name: 'Sekolah Ditolak',
  });
  assert.equal(storageRequests.length, 2);
  assert.equal(storageRequests[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(storageRequests[1].options.body), {
    prefixes: ['user-1/1700000000000.jpg'],
  });
  assert.deepEqual(res.body.data, {
    school_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    school_name: 'Sekolah Ditolak',
    deleted_users: 2,
    deleted_records: 18,
  });
});

test('School admins cannot invoke rejected-school deletion', async t => {
  let rpcCalled = false;
  adminFetch(t, 'school_admin', async (url, options) => {
    if (String(url).includes('/rpc/delete_rejected_school')) rpcCalled = true;
    return new Response(JSON.stringify([]), { status: 200 });
  });

  const res = await call('POST', {
    action: 'delete-rejected',
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    confirm_name: 'Sekolah Ditolak',
  });
  assert.equal(res.statusCode, 403);
  assert.equal(rpcCalled, false);
});

test('Rejected-school deletion reports incomplete selfie cleanup explicitly', async t => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(global, 'fetch', async url => {
    const requestUrl = String(url);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{ id: 'admin-1', role: 'super_admin', status: 'aktif', school_id: null }]), { status: 200 });
    }
    if (requestUrl.includes('/rpc/delete_rejected_school')) {
      return new Response(JSON.stringify({ deleted_user_ids: ['user-1'] }), { status: 200 });
    }
    if (requestUrl.endsWith('/storage/v1/object/list/selfies')) {
      return new Response(JSON.stringify({ message: 'Storage unavailable' }), { status: 503 });
    }
    throw new Error(`Unexpected upstream request: ${requestUrl}`);
  });

  const res = await call('POST', {
    action: 'delete-rejected',
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    confirm_name: 'Sekolah Ditolak',
  });
  assert.equal(res.statusCode, 503);
  assert.match(res.body.error, /Rekod sekolah telah dipadam, tetapi sebahagian fail selfie/);
});
