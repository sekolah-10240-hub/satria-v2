const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const handler = require('../api/admin/users');

const SCHOOL_ID = 'f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea';
const ATTENDANCE_ID = 'a4d619ee-62d3-40ef-a677-f46da4dddfd1';

function jsonResponse(status, value) {
  return new Response(JSON.stringify(value), { status });
}

function createRes() {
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
  category = null,
  approvalStatus = 'pending',
  recordSchoolId = SCHOOL_ID,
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
      return jsonResponse(200, [{ id: 'admin-user', role, kategori: category, status: 'aktif', school_id: SCHOOL_ID }]);
    }
    if (url.pathname === '/rest/v1/schools') {
      return jsonResponse(200, [{ id: SCHOOL_ID, status: 'active' }]);
    }
    if (url.pathname === '/rest/v1/attendance' && method === 'GET') {
      if (url.searchParams.has('id')) {
        if (recordSchoolId !== SCHOOL_ID && url.searchParams.get('users.school_id') === `eq.${SCHOOL_ID}`) {
          return jsonResponse(200, []);
        }
        return jsonResponse(200, [{
          id: ATTENDANCE_ID, user_id: 'teacher-1', approval_status: approvalStatus,
          users: { school_id: recordSchoolId },
        }]);
      }
      return jsonResponse(200, [{
        id: ATTENDANCE_ID, user_id: 'teacher-1', approval_type: 'offline', approval_status: 'pending',
        users: { school_id: SCHOOL_ID },
      }]);
    }
    if (url.pathname === '/rest/v1/attendance' && method === 'PATCH') {
      const update = JSON.parse(options.body);
      return jsonResponse(200, [{
        id: ATTENDANCE_ID, approval_type: 'offline', approval_status: update.approval_status,
        approved_by: update.approved_by, approved_at: update.approved_at,
      }]);
    }
    if (url.pathname === '/rest/v1/audit_logs' && method === 'POST') {
      return jsonResponse(201, []);
    }
    throw new Error(`Unexpected request: ${method} ${url.pathname}`);
  };
  return { requests, fetchMock };
}

async function invoke(req) {
  const res = createRes();
  await handler(req, res);
  return res;
}

test('school admin lists only pending records from their school', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock } = mockFetch();
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'GET',
      headers: { 'x-satria-session': 'valid-session' },
      query: { action: 'attendance-approval' },
    });
    const attendanceRequest = requests.find(({ url }) => url.pathname === '/rest/v1/attendance');
    assert.equal(response.statusCode, 200);
    assert.match(attendanceRequest.url.searchParams.get('select'), /users!attendance_user_id_fkey!inner/);
    assert.equal(attendanceRequest.url.searchParams.get('approval_status'), 'eq.pending');
    assert.equal(attendanceRequest.url.searchParams.get('users.school_id'), `eq.${SCHOOL_ID}`);
  } finally {
    global.fetch = originalFetch;
  }
});

test('authorized school admin approves a pending record and creates an audit entry', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock } = mockFetch();
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'POST',
      headers: { 'x-satria-session': 'valid-session' },
      query: { action: 'attendance-approval' },
      body: { attendance_id: ATTENDANCE_ID },
    });
    const patch = requests.find(({ url, method }) => url.pathname === '/rest/v1/attendance' && method === 'PATCH');
    assert.equal(response.statusCode, 200);
    assert.equal(JSON.parse(patch.options.body).approval_status, 'approved');
    assert.equal(JSON.parse(patch.options.body).approved_by, 'admin-user');
    const recordLookup = requests.find(({ url, method }) => url.pathname === '/rest/v1/attendance' && method === 'GET' && url.searchParams.has('id'));
    assert.match(recordLookup.url.searchParams.get('select'), /users!attendance_user_id_fkey!inner/);
    assert.equal(patch.url.searchParams.get('approval_status'), 'eq.pending');
    assert.ok(requests.some(({ url }) => url.pathname === '/rest/v1/audit_logs'));
  } finally {
    global.fetch = originalFetch;
  }
});

test('non-admin users cannot approve attendance', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock } = mockFetch({ role: 'guru' });
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'GET',
      headers: { 'x-satria-session': 'valid-session' },
      query: { action: 'attendance-approval' },
    });
    assert.equal(response.statusCode, 403);
    assert.equal(requests.some(({ url }) => url.pathname === '/rest/v1/attendance'), false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('school administrator category cannot access punch approvals', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock } = mockFetch({ role: 'guru', category: 'pentadbir' });
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'GET',
      headers: { 'x-satria-session': 'valid-session' },
      query: { action: 'attendance-approval' },
    });
    assert.equal(response.statusCode, 403);
    assert.equal(requests.some(({ url }) => url.pathname === '/rest/v1/attendance'), false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('school admin cannot approve a record linked to another school', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock } = mockFetch({ recordSchoolId: 'another-school' });
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'POST',
      headers: { 'x-satria-session': 'valid-session' },
      query: { action: 'attendance-approval' },
      body: { attendance_id: ATTENDANCE_ID },
    });
    assert.equal(response.statusCode, 404);
    assert.equal(requests.some(({ method }) => method === 'PATCH'), false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('already processed attendance cannot be approved twice', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock } = mockFetch({ approvalStatus: 'approved' });
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'POST',
      headers: { 'x-satria-session': 'valid-session' },
      query: { action: 'attendance-approval' },
      body: { attendance_id: ATTENDANCE_ID },
    });
    assert.equal(response.statusCode, 409);
    assert.equal(requests.some(({ method }) => method === 'PATCH'), false);
  } finally {
    global.fetch = originalFetch;
  }
});
