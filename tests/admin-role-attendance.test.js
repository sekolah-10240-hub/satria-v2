const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const handler = require('../api/admin/users');

const SCHOOL_ID = 'f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea';
const TARGET_USER = 'fa1ec252-1aa5-4213-a53d-5322bcf55e91';

function jsonResponse(status, value) {
  return new Response(JSON.stringify(value), { status });
}

function response() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() { this.ended = true; return this; },
  };
}

function mockFetch({
  role = 'system_admin',
  schoolId = SCHOOL_ID,
  selectedSchool = false,
  userExists = true,
  appointmentReason = null,
} = {}) {
  const requests = [];
  const fetchMock = async (input, options = {}) => {
    const url = new URL(input);
    const method = options.method || 'GET';
    requests.push({ url, method, options });

    if (url.pathname === '/rest/v1/sessions') {
      return jsonResponse(200, [{ user_id: 'admin-user', expires_at: new Date(Date.now() + 60_000).toISOString() }]);
    }
    if (url.pathname === '/rest/v1/users') {
      if (url.searchParams.get('id') === `eq.${TARGET_USER}`) {
        return jsonResponse(200, userExists ? [{ id: TARGET_USER }] : []);
      }
      return jsonResponse(200, [{
        id: 'admin-user', nama: 'Admin', role, status: 'aktif',
        school_id: role === 'super_admin' ? null : schoolId,
      }]);
    }
    if (url.pathname === '/rest/v1/schools') {
      return jsonResponse(200, [{ id: SCHOOL_ID, name: 'Sekolah Ujian', status: 'active' }]);
    }
    if (url.pathname === '/rest/v1/rpc/appoint_system_admin') {
      return jsonResponse(200, appointmentReason
        ? { reason: appointmentReason }
        : {
        data: { id: TARGET_USER, nama: 'Pengguna', role: 'system_admin', school_id: SCHOOL_ID },
        });
    }
    if (url.pathname === '/rest/v1/attendance' && method === 'GET') return jsonResponse(200, []);
    if (url.pathname === '/rest/v1/attendance' && method === 'POST') {
      return jsonResponse(201, [{ id: 'attendance-1', ...JSON.parse(options.body) }]);
    }
    if (url.pathname === '/rest/v1/audit_logs' && method === 'POST') return jsonResponse(201, []);
    throw new Error(`Unexpected request: ${method} ${url.pathname}`);
  };

  const headers = role === 'super_admin' && selectedSchool
    ? { 'x-satria-school-context': SCHOOL_ID }
    : {};
  return { requests, fetchMock, headers };
}

async function invoke(req) {
  const res = response();
  await handler(req, res);
  return res;
}

test('school admin appointment is delegated to the school-locked three-admin cap', async (t) => {
  const { requests, fetchMock } = mockFetch();
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'POST',
    query: { action: 'appoint-school-admin' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { user_id: TARGET_USER },
  });
  const rpc = requests.find(({ url }) => url.pathname === '/rest/v1/rpc/appoint_system_admin');
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(JSON.parse(rpc.options.body).p_school_id, SCHOOL_ID);
  assert.equal(JSON.parse(rpc.options.body).p_enforce_limit, true);
});

test('legacy school admin role can appoint in its own school under the same cap', async (t) => {
  const { requests, fetchMock } = mockFetch({ role: 'admin_school' });
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'POST',
    query: { action: 'appoint-school-admin' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { user_id: TARGET_USER },
  });
  const rpc = requests.find(({ url }) => url.pathname === '/rest/v1/rpc/appoint_system_admin');
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(JSON.parse(rpc.options.body).p_school_id, SCHOOL_ID);
  assert.equal(JSON.parse(rpc.options.body).p_enforce_limit, true);
});

test('super admin appointment requires selected school but bypasses the school-admin cap', async (t) => {
  const { requests, fetchMock, headers } = mockFetch({ role: 'super_admin', selectedSchool: true });
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'POST',
    query: { action: 'appoint-school-admin' },
    headers: { 'x-satria-admin-session': 'valid-session', ...headers },
    body: { user_id: TARGET_USER },
  });
  const rpc = requests.find(({ url }) => url.pathname === '/rest/v1/rpc/appoint_system_admin');
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(JSON.parse(rpc.options.body).p_school_id, SCHOOL_ID);
  assert.equal(JSON.parse(rpc.options.body).p_enforce_limit, false);
});

test('ordinary admin cannot appoint a school admin', async (t) => {
  const { requests, fetchMock } = mockFetch({ role: 'admin' });
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'POST',
    query: { action: 'appoint-school-admin' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { user_id: TARGET_USER },
  });
  assert.equal(res.statusCode, 403, JSON.stringify(res.body));
  assert.equal(requests.some(({ url }) => url.pathname === '/rest/v1/rpc/appoint_system_admin'), false);
});

test('school admin receives a clear conflict when the three-admin cap is reached', async (t) => {
  const { requests, fetchMock } = mockFetch({ appointmentReason: 'limit_reached' });
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'POST',
    query: { action: 'appoint-school-admin' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { user_id: TARGET_USER },
  });
  assert.equal(res.statusCode, 409, JSON.stringify(res.body));
  assert.match(res.body.error, /maksimum 3/);
  assert.equal(requests.some(({ url }) => url.pathname === '/rest/v1/audit_logs'), false);
});

test('general user editing cannot bypass the school admin appointment flow', async (t) => {
  const { requests, fetchMock } = mockFetch({ role: 'admin' });
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'POST',
    query: { action: 'update-user' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { id: TARGET_USER, user: { role: 'system_admin' } },
  });
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /Lantik System Admin/);
  assert.equal(requests.some(({ method }) => method === 'PATCH'), false);
});

test('super admin can promote an existing admin account to super admin', async (t) => {
  const { requests, fetchMock } = mockFetch({ role: 'super_admin' });
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'POST',
    query: { action: 'update-user' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { id: TARGET_USER, user: { role: 'super_admin' } },
  });
  const patch = requests.find(({ method, url }) => url.pathname === '/rest/v1/users' && method === 'PATCH');
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.deepEqual(JSON.parse(patch.options.body), { role: 'super_admin', school_admin_access: false });
});

test('non-super admin cannot promote a user to super admin', async (t) => {
  const { requests, fetchMock } = mockFetch({ role: 'admin' });
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'POST',
    query: { action: 'update-user' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { id: TARGET_USER, user: { role: 'super_admin' } },
  });
  assert.equal(res.statusCode, 400, JSON.stringify(res.body));
  assert.equal(requests.some(({ method }) => method === 'PATCH'), false);
});

test('direct user writes cannot grant super admin outside the role endpoint', async (t) => {
  const { requests, fetchMock } = mockFetch({ role: 'admin' });
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'PATCH',
    query: { data_path: `users?id=eq.${TARGET_USER}` },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { role: 'super_admin' },
  });
  assert.equal(res.statusCode, 403, JSON.stringify(res.body));
  assert.match(res.body.error, /Hanya Super Admin/);
  assert.equal(requests.some(({ method, url }) => url.pathname === '/rest/v1/users' && method === 'PATCH'), false);
});

test('direct scoped user writes cannot bypass the school admin appointment flow', async (t) => {
  const { requests, fetchMock } = mockFetch();
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'PATCH',
    query: { data_path: `users?id=eq.${TARGET_USER}` },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { role: 'system_admin' },
  });
  assert.equal(res.statusCode, 403);
  assert.match(res.body.error, /Lantik System Admin/);
  assert.equal(requests.some(({ method, url }) => url.pathname === '/rest/v1/users' && method === 'PATCH'), false);
});

test('super admin must choose a school before appointing an administrator', async (t) => {
  const { requests, fetchMock } = mockFetch({ role: 'super_admin' });
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'POST',
    query: { action: 'appoint-school-admin' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { user_id: TARGET_USER },
  });
  assert.equal(res.statusCode, 400);
  assert.equal(requests.some(({ url }) => url.pathname === '/rest/v1/rpc/appoint_system_admin'), false);
});

test('super admin attendance requires a selected school and a user belonging to it', async (t) => {
  const { requests, fetchMock, headers } = mockFetch({
    role: 'super_admin', selectedSchool: true, userExists: false,
  });
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'POST',
    query: { action: 'super-admin-attendance' },
    headers: { 'x-satria-admin-session': 'valid-session', ...headers },
    body: {
      user_id: TARGET_USER, tarikh: '2026-10-29', masa: '07:30',
      punch_type: 'masuk_sekolah', status: 'hadir',
    },
  });
  assert.equal(res.statusCode, 404, JSON.stringify(res.body));
  assert.equal(requests.some(({ url, method }) => url.pathname === '/rest/v1/attendance' && method === 'POST'), false);
});

test('super admin adds an attendance punch without manual or offline markers', async (t) => {
  const { requests, fetchMock, headers } = mockFetch({ role: 'super_admin', selectedSchool: true });
  t.mock.method(global, 'fetch', fetchMock);
  const res = await invoke({
    method: 'POST',
    query: { action: 'super-admin-attendance' },
    headers: { 'x-satria-admin-session': 'valid-session', ...headers },
    body: {
      user_id: TARGET_USER, tarikh: '2026-10-29', masa: '07:30',
      punch_type: 'masuk_sekolah', status: 'hadir', lokasi: 'Sekolah Ujian',
    },
  });
  const insert = requests.find(({ url, method }) => url.pathname === '/rest/v1/attendance' && method === 'POST');
  const record = JSON.parse(insert.options.body);
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(record.school_id, SCHOOL_ID);
  assert.equal(record.masa, '07:30:00');
  assert.equal(Object.hasOwn(record, 'device_id'), false);
  assert.equal(Object.hasOwn(record, 'is_offline'), false);
  assert.equal(Object.hasOwn(record, 'approval_status'), false);
});
