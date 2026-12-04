const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
const handler = require('../api/admin/users');

const schoolId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const requestId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function response() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end(value) { this.ended = true; this.image = value; return this; },
  };
}

function mockAdminFetch(t, emergencyHandler, rpcHandler, storageHandler) {
  const requests = [];
  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    requests.push({ url: requestUrl, options });
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{
        id: 'admin-1',
        role: 'admin',
        status: 'aktif',
        school_id: schoolId,
      }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?')) {
      return new Response(JSON.stringify([{ id: schoolId, status: 'active' }]), { status: 200 });
    }
    if (requestUrl.includes('/storage/v1/')) {
      if (!storageHandler) throw new Error(`Unexpected storage request: ${requestUrl}`);
      return storageHandler(requestUrl, options);
    }
    if (requestUrl.includes('/rpc/resolve_emergency_request')) return rpcHandler(requestUrl, options);
    if (requestUrl.includes('/audit_logs')) return new Response(null, { status: 201 });
    if (requestUrl.includes('/emergency_requests?')) return emergencyHandler(requestUrl, options);
    throw new Error(`Unexpected upstream request: ${requestUrl}`);
  });
  return requests;
}

function call(method, query, body) {
  const res = response();
  return handler({
    method,
    query: { action: 'emergency-requests', ...query },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body,
  }, res).then(() => res);
}

test('Emergency request list uses an explicit user relation and the admin school scope', async t => {
  const requests = mockAdminFetch(t, async () => new Response(JSON.stringify([{
    id: requestId,
    created_at: new Date().toISOString(),
    selfie_storage_path: 'requests/private.jpg',
    users: { nama: 'Pengguna Contoh' },
  }]), { status: 200 }));

  const res = await call('GET', { status: 'menunggu_pengesahan', offset: '50' });
  const upstream = requests.find(request => request.url.includes('/emergency_requests?'));
  const url = new URL(upstream.url);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data[0].id, requestId);
  assert.equal(res.body.data[0].selfie_available, true);
  assert.equal(res.body.data[0].selfie_storage_path, undefined);
  assert.equal(res.body.data[0].selfie_drive_file_id, undefined);
  assert.equal(url.searchParams.get('select'), '*,users!emergency_requests_user_id_fkey(nama,no_kp,jawatan)');
  assert.equal(url.searchParams.get('status'), 'eq.menunggu_pengesahan');
  assert.equal(url.searchParams.get('limit'), '50');
  assert.equal(url.searchParams.get('offset'), '50');
  assert.equal(url.searchParams.get('school_id'), `eq.${schoolId}`);
});

test('Emergency selfie lookup is restricted to the admin school before reading private storage', async t => {
  const requests = mockAdminFetch(t, async () => new Response(JSON.stringify([])));
  const res = response();
  await handler({
    method: 'GET',
    query: { action: 'emergency-selfie', id: requestId },
    headers: { 'x-satria-admin-session': 'valid-session' },
  }, res);

  const lookup = requests.find(request => request.url.includes('/emergency_requests?'));
  const url = new URL(lookup.url);

  assert.equal(res.statusCode, 404);
  assert.equal(url.searchParams.get('school_id'), `eq.${schoolId}`);
  assert.equal(requests.some(request => request.url.includes('/storage/v1/')), false);
});

test('Emergency selfie is served from private storage only while within its retention period', async t => {
  const image = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const requests = mockAdminFetch(
    t,
    async () => new Response(JSON.stringify([{
      id: requestId,
      selfie_storage_path: 'requests/private.jpg',
      created_at: new Date().toISOString(),
    }])),
    null,
    async () => new Response(image, { status: 200, headers: { 'Content-Type': 'image/jpeg' } }),
  );
  const res = response();
  await handler({
    method: 'GET',
    query: { action: 'emergency-selfie', id: requestId },
    headers: { 'x-satria-admin-session': 'valid-session' },
  }, res);

  const lookup = requests.find(request => request.url.includes('/emergency_requests?'));
  const storage = requests.find(request => request.url.includes('/storage/v1/'));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.image, image);
  assert.equal(new URL(lookup.url).searchParams.get('school_id'), `eq.${schoolId}`);
  assert.match(storage.url, /\/object\/authenticated\/emergency-selfies\/requests\/private\.jpg$/);
  assert.equal(storage.options.headers.Authorization, 'Bearer test-service-role-key');
  assert.equal(res.headers['Cache-Control'], 'private, no-store');
});

test('Emergency selfie past the seven-day retention period is not served', async t => {
  const requests = mockAdminFetch(t, async () => new Response(JSON.stringify([{
    id: requestId,
    selfie_storage_path: 'requests/expired.jpg',
    created_at: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(),
  }])));
  const res = response();
  await handler({
    method: 'GET',
    query: { action: 'emergency-selfie', id: requestId },
    headers: { 'x-satria-admin-session': 'valid-session' },
  }, res);

  assert.equal(res.statusCode, 404);
  assert.equal(requests.some(request => request.url.includes('/storage/v1/')), false);
});

test('Emergency request rejection is handled transactionally by the RPC and requires a reason', async t => {
  const requests = mockAdminFetch(t, null, async (_url, options) => {
    assert.equal(options.method, 'POST');
    return new Response(JSON.stringify({
      request_id: requestId,
      status: 'ditolak',
      attendance_id: null,
      punch_type: 'masuk_sekolah',
    }), { status: 200 });
  });

  const res = await call('POST', {}, {
    id: requestId,
    decision: 'ditolak',
    note: '  Maklumat tidak lengkap  ',
  });
  const upstream = requests.find(request => request.url.includes('/rpc/resolve_emergency_request'));
  const body = JSON.parse(upstream.options.body);

  assert.equal(res.statusCode, 200);
  assert.equal(body.p_decision, 'ditolak');
  assert.equal(body.p_note, 'Maklumat tidak lengkap');
  assert.equal(body.p_admin_id, 'admin-1');
  assert.equal(body.p_school_id, schoolId);
  assert.equal(requests.some(request => request.url.includes('/emergency_requests?') && request.options.method === 'PATCH'), false);
});

test('Emergency request approval calls the attendance-creating RPC without a rejection note', async t => {
  const requests = mockAdminFetch(t, null, async (_url, options) => {
    assert.equal(options.method, 'POST');
    return new Response(JSON.stringify({
      request_id: requestId,
      status: 'diluluskan',
      attendance_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      punch_type: 'keluar_sekolah',
    }), { status: 200 });
  });

  const res = await call('POST', {}, {
    id: requestId,
    decision: 'diluluskan',
  });
  const upstream = requests.find(request => request.url.includes('/rpc/resolve_emergency_request'));
  const body = JSON.parse(upstream.options.body);

  assert.equal(res.statusCode, 200);
  assert.equal(body.p_decision, 'diluluskan');
  assert.equal(body.p_note, null);
  assert.equal(body.p_request_id, requestId);
  assert.equal(requests.some(request => request.url.includes('/emergency_requests?') && request.options.method === 'PATCH'), false);
});

test('Admin can change the punch type of a pending emergency request within their school', async t => {
  const requests = mockAdminFetch(t, async (_url, options) => {
    assert.equal(options.method, 'PATCH');
    assert.deepEqual(JSON.parse(options.body), { punch_type: 'keluar_sekolah' });
    return new Response(JSON.stringify([{
      id: requestId,
      status: 'menunggu_pengesahan',
      punch_type: 'keluar_sekolah',
    }]), { status: 200 });
  });

  const res = await call('POST', {}, {
    id: requestId,
    operation: 'update-punch-type',
    punch_type: 'keluar_sekolah',
  });
  const update = requests.find(request => request.url.includes('/emergency_requests?') && request.options.method === 'PATCH');
  const url = new URL(update.url);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.punch_type, 'keluar_sekolah');
  assert.equal(url.searchParams.get('status'), 'eq.menunggu_pengesahan');
  assert.equal(url.searchParams.get('school_id'), `eq.${schoolId}`);
  assert.equal(requests.some(request => request.url.includes('/audit_logs')), true);
});

test('Emergency request punch type cannot be changed after it is no longer pending', async t => {
  const requests = mockAdminFetch(t, async () => new Response(JSON.stringify([]), { status: 200 }));

  const res = await call('POST', {}, {
    id: requestId,
    operation: 'update-punch-type',
    punch_type: 'keluar_sekolah',
  });

  assert.equal(res.statusCode, 409);
  assert.match(res.body.error, /tidak lagi menunggu/);
  assert.equal(requests.some(request => request.url.includes('/audit_logs')), false);
});

test('Emergency request punch type update rejects invalid values before reaching Supabase', async t => {
  const requests = mockAdminFetch(t, async () => {
    throw new Error('Invalid punch type must not reach Supabase.');
  });

  const res = await call('POST', {}, {
    id: requestId,
    operation: 'update-punch-type',
    punch_type: 'masuk',
  });

  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /jenis punch tidak sah/);
  assert.equal(requests.some(request => request.url.includes('/emergency_requests?')), false);
});

test('Emergency request rejection cannot omit its reason', async t => {
  const requests = mockAdminFetch(t, async () => {
    throw new Error('A request without a reason must not reach Supabase.');
  });

  const res = await call('POST', {}, {
    id: requestId,
    decision: 'ditolak',
    note: ' ',
  });

  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /Ulasan penolakan diperlukan/);
  assert.equal(requests.some(request => request.url.includes('/emergency_requests?')), false);
});

test('Emergency approval returns conflict when a punch of the same type already exists', async t => {
  const requests = mockAdminFetch(t, null, async () => new Response(JSON.stringify({
    message: 'Punch jenis ini sudah direkodkan untuk guru pada tarikh tersebut.',
  }), { status: 400 }));

  const res = await call('POST', {}, {
    id: requestId,
    decision: 'diluluskan',
  });

  assert.equal(res.statusCode, 409);
  assert.match(res.body.error, /sudah direkodkan/);
  assert.equal(requests.some(request => request.url.includes('/audit_logs')), false);
});
