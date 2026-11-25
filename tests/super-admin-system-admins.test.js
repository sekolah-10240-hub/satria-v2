const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-service-role-key';
const handler = require('../api/admin/users');

const superAdmin = {
  id: '00000000-0000-4000-8000-000000000001',
  nama: 'Super Admin',
  role: 'super_admin',
  status: 'aktif',
  school_id: null,
  school_admin_access: false,
};
const schoolId = '00000000-0000-4000-8000-000000000002';

function response(data, status = 200) {
  return new Response(data === null ? '' : JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createRes() {
  return {
    headers: {},
    statusCode: 200,
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end(value) { this.body = value; return this; },
  };
}

async function invoke(req, fetchImpl) {
  const originalFetch = global.fetch;
  global.fetch = fetchImpl;
  try {
    const res = createRes();
    await handler({
      headers: { 'x-satria-admin-session': 'session-token' },
      ...req,
      query: { action: 'system-admins', ...req.query },
    }, res);
    return res;
  } finally {
    global.fetch = originalFetch;
  }
}

function mockSupabase({
  actor = superAdmin,
  listedUsers = [],
  duplicate = [],
  createdUsers = [],
  schoolStatus = 'active',
} = {}) {
  const calls = [];
  const fetchImpl = async (input, options = {}) => {
    const url = new URL(input);
    const path = url.pathname.replace('/rest/v1/', '');
    const method = options.method || 'GET';
    calls.push({ path, method, body: options.body ? JSON.parse(options.body) : null });

    if (path === 'sessions') return response([{ user_id: actor.id, expires_at: '2999-01-01T00:00:00.000Z' }]);
    if (path === 'users' && method === 'GET' && url.searchParams.has('id')) return response([actor]);
    if (path === 'users' && method === 'GET' && url.searchParams.has('no_kp')) return response(duplicate);
    if (path === 'users' && method === 'GET' && url.searchParams.has('or')) return response(listedUsers);
    if (path === 'schools') return response([{ id: schoolId, status: schoolStatus }]);
    if (path === 'users' && method === 'POST') return response(createdUsers);
    if (path === 'audit_logs' && method === 'POST') return response(null);
    throw new Error(`Unexpected Supabase request: ${method} ${url}`);
  };
  return { calls, fetchImpl };
}

test('only Super Admin can read the cross-school System Admin list', async () => {
  const listedUsers = [
    { id: 'a', nama: 'System Admin', role: 'system_admin', school_admin_access: true },
    { id: 'b', nama: 'Legacy School Admin', role: 'school_admin', school_admin_access: false },
    { id: 'c', nama: 'Restricted Admin', role: 'admin_school', school_admin_access: true },
    { id: 'd', nama: 'Super Admin', role: 'super_admin', school_admin_access: true },
    { id: 'e', nama: 'Legacy Access', role: 'admin', school_admin_access: true },
  ];
  const mock = mockSupabase({ listedUsers });
  const result = await invoke({ method: 'GET' }, mock.fetchImpl);
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body.data.map(user => user.id), ['a', 'b', 'e']);

  const scopedActor = { ...superAdmin, role: 'system_admin', school_id: schoolId };
  const scopedMock = mockSupabase({ actor: scopedActor });
  const denied = await invoke({ method: 'GET' }, scopedMock.fetchImpl);
  assert.equal(denied.statusCode, 403);
  assert.equal(scopedMock.calls.some(call => call.path === 'users' && call.method === 'POST'), false);
});

test('Super Admin can create a new System Admin account for an active school', async () => {
  const created = {
    id: '00000000-0000-4000-8000-000000000003',
    nama: 'New Admin',
    no_kp: '900101015432',
    role: 'system_admin',
    status: 'aktif',
    school_id: schoolId,
    school_admin_access: true,
  };
  const mock = mockSupabase({ createdUsers: [created] });
  const result = await invoke({
    method: 'POST',
    body: {
      nama: ' New Admin ',
      no_kp: '900101015432',
      school_id: schoolId,
      jawatan: '',
      telefon: '',
      emel: '',
    },
  }, mock.fetchImpl);

  assert.equal(result.statusCode, 201);
  assert.equal(result.body.data.role, 'system_admin');
  const inserted = mock.calls.find(call => call.path === 'users' && call.method === 'POST');
  assert.equal(inserted.body.nama, 'New Admin');
  assert.equal(inserted.body.school_id, schoolId);
  assert.equal(inserted.body.school_admin_access, true);
});

test('System Admin creation rejects duplicate No. KP before inserting', async () => {
  const mock = mockSupabase({ duplicate: [{ id: 'existing-user' }] });
  const result = await invoke({
    method: 'POST',
    body: { nama: 'New Admin', no_kp: '900101015432', school_id: schoolId },
  }, mock.fetchImpl);

  assert.equal(result.statusCode, 409);
  assert.equal(mock.calls.some(call => call.path === 'users' && call.method === 'POST'), false);
});

test('System Admin creation is Super Admin-only and requires an active school', async () => {
  const scopedActor = { ...superAdmin, role: 'system_admin', school_id: schoolId };
  const deniedMock = mockSupabase({ actor: scopedActor });
  const denied = await invoke({
    method: 'POST',
    body: { nama: 'New Admin', no_kp: '900101015432', school_id: schoolId },
  }, deniedMock.fetchImpl);
  assert.equal(denied.statusCode, 403);
  assert.equal(deniedMock.calls.some(call => call.path === 'users' && call.method === 'POST'), false);

  const inactiveMock = mockSupabase({ schoolStatus: 'inactive' });
  const inactive = await invoke({
    method: 'POST',
    body: { nama: 'New Admin', no_kp: '900101015432', school_id: schoolId },
  }, inactiveMock.fetchImpl);
  assert.equal(inactive.statusCode, 409);
  assert.equal(inactiveMock.calls.some(call => call.path === 'users' && call.method === 'POST'), false);
});
