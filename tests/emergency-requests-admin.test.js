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
    end() { this.ended = true; return this; },
  };
}

function mockAdminFetch(t, emergencyHandler) {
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
    users: { nama: 'Pengguna Contoh' },
  }]), { status: 200 }));

  const res = await call('GET', { status: 'menunggu_pengesahan', offset: '50' });
  const upstream = requests.find(request => request.url.includes('/emergency_requests?'));
  const url = new URL(upstream.url);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data[0].id, requestId);
  assert.equal(url.searchParams.get('select'), '*,users!emergency_requests_user_id_fkey(nama,no_kp,jawatan)');
  assert.equal(url.searchParams.get('status'), 'eq.menunggu_pengesahan');
  assert.equal(url.searchParams.get('limit'), '50');
  assert.equal(url.searchParams.get('offset'), '50');
  assert.equal(url.searchParams.get('school_id'), `eq.${schoolId}`);
});

test('Emergency request rejection records the reviewer and requires a reason', async t => {
  const requests = mockAdminFetch(t, async (_url, options) => {
    assert.equal(options.method, 'PATCH');
    return new Response(JSON.stringify([{
      id: requestId,
      status: 'ditolak',
      ulasan_admin: 'Maklumat tidak lengkap',
      reviewed_by: 'admin-1',
    }]), { status: 200 });
  });

  const res = await call('POST', {}, {
    id: requestId,
    decision: 'ditolak',
    note: '  Maklumat tidak lengkap  ',
  });
  const upstream = requests.find(request => request.url.includes('/emergency_requests?'));
  const body = JSON.parse(upstream.options.body);

  assert.equal(res.statusCode, 200);
  assert.equal(body.status, 'ditolak');
  assert.equal(body.ulasan_admin, 'Maklumat tidak lengkap');
  assert.equal(body.reviewed_by, 'admin-1');
  assert.match(upstream.url, new RegExp(`school_id=eq.${schoolId}`));
  assert.match(upstream.url, /status=eq\.menunggu_pengesahan/);
});

test('Emergency request approval clears the rejection reason and needs no note', async t => {
  const requests = mockAdminFetch(t, async (_url, options) => {
    assert.equal(options.method, 'PATCH');
    return new Response(JSON.stringify([{
      id: requestId,
      status: 'diluluskan',
      reviewed_by: 'admin-1',
    }]), { status: 200 });
  });

  const res = await call('POST', {}, {
    id: requestId,
    decision: 'diluluskan',
  });
  const upstream = requests.find(request => request.url.includes('/emergency_requests?'));
  const body = JSON.parse(upstream.options.body);

  assert.equal(res.statusCode, 200);
  assert.equal(body.status, 'diluluskan');
  assert.equal(body.ulasan_admin, null);
  assert.equal(body.reviewed_by, 'admin-1');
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
