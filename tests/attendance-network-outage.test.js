const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const handler = require('../api/admin/users');

const SCHOOL_ID = 'f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea';
const ADMIN_ID = 'admin-user';
const ATTENDANCE_IDS = [
  'a4d619ee-62d3-40ef-a677-f46da4dddfd1',
  'b4d619ee-62d3-40ef-a677-f46da4dddfd2',
];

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

function mockFetch() {
  const requests = [];
  let outageMode = 'bulk_approve';
  const fetchMock = async (input, options = {}) => {
    const url = new URL(input);
    const method = options.method || 'GET';
    requests.push({ url, method, options });

    if (url.pathname === '/rest/v1/sessions') {
      return jsonResponse(200, [{ user_id: ADMIN_ID, expires_at: new Date(Date.now() + 60_000).toISOString() }]);
    }
    if (url.pathname === '/rest/v1/users') {
      const userId = url.searchParams.get('id')?.replace('eq.', '');
      return jsonResponse(200, [{
        id: userId || ADMIN_ID,
        role: 'system_admin',
        status: 'aktif',
        school_id: SCHOOL_ID,
      }]);
    }
    if (url.pathname === '/rest/v1/schools') {
      return jsonResponse(200, [{ id: SCHOOL_ID, status: 'active' }]);
    }
    if (url.pathname === '/rest/v1/attendance_network_outages' && method === 'POST') {
      const payload = JSON.parse(options.body);
      outageMode = payload.handling_mode;
      return jsonResponse(201, [{ id: 'outage-1', ...payload }]);
    }
    if (url.pathname === '/rest/v1/attendance_network_outages' && method === 'GET') {
      const requestedMode = url.searchParams.get('handling_mode')?.replace('eq.', '');
      if (requestedMode && requestedMode !== outageMode) return jsonResponse(200, []);
      return jsonResponse(200, [{ declared_by: ADMIN_ID, handling_mode: outageMode }]);
    }
    if (url.pathname === '/rest/v1/attendance' && method === 'GET') {
      if (url.searchParams.has('id')) {
        return jsonResponse(200, [{
          id: ATTENDANCE_IDS[0], tarikh: '2026-10-29',
          users: { school_id: SCHOOL_ID },
        }]);
      }
      return jsonResponse(200, ATTENDANCE_IDS.map((id) => ({
        id, users: { school_id: SCHOOL_ID },
      })));
    }
    if (url.pathname === '/rest/v1/attendance' && method === 'PATCH') {
      return jsonResponse(200, ATTENDANCE_IDS.map((id) => ({
        id, approval_status: 'approved',
      })));
    }
    if (url.pathname === '/rest/v1/audit_logs' && method === 'POST') {
      return jsonResponse(201, []);
    }
    throw new Error(`Unexpected request: ${method} ${url.pathname}`);
  };
  return { requests, fetchMock, setOutageMode: (mode) => { outageMode = mode; } };
}

async function invoke(req) {
  const res = createRes();
  await handler(req, res);
  return res;
}

test('auto outage declaration approves only pending offline records from the selected school and date', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock } = mockFetch();
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'POST',
      headers: { 'x-satria-admin-session': 'admin-session' },
      query: { action: 'attendance-network-outage' },
      body: { operation: 'declare', outage_date: '2026-10-29', handling_mode: 'auto_approve' },
    });
    const query = requests.find(({ url, method }) => url.pathname === '/rest/v1/attendance' && method === 'GET');
    const patch = requests.find(({ url, method }) => url.pathname === '/rest/v1/attendance' && method === 'PATCH');
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.approved_count, 2);
    assert.equal(query.url.searchParams.get('is_offline'), 'eq.true');
    assert.equal(query.url.searchParams.get('tarikh'), 'eq.2026-10-29');
    assert.equal(query.url.searchParams.get('users.school_id'), `eq.${SCHOOL_ID}`);
    assert.equal(JSON.parse(patch.options.body).approval_status, 'approved');
  } finally {
    global.fetch = originalFetch;
  }
});

test('bulk approval is available only for a day declared in bulk mode', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock, setOutageMode } = mockFetch();
  setOutageMode('bulk_approve');
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'POST',
      headers: { 'x-satria-admin-session': 'admin-session' },
      query: { action: 'attendance-network-outage' },
      body: { operation: 'bulk-approve', outage_date: '2026-10-29', handling_mode: 'bulk_approve' },
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.approved_count, 2);
    assert.ok(requests.some(({ url }) =>
      url.pathname === '/rest/v1/attendance_network_outages' &&
      url.searchParams.get('outage_date') === 'eq.2026-10-29'
    ));
  } finally {
    global.fetch = originalFetch;
  }
});

test('school admin can list declared network outages with GET', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock } = mockFetch();
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'GET',
      headers: { 'x-satria-admin-session': 'admin-session' },
      query: { action: 'attendance-network-outage' },
    });
    const outageRequest = requests.find(({ url, method }) =>
      url.pathname === '/rest/v1/attendance_network_outages' && method === 'GET'
    );
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.data, [{ declared_by: ADMIN_ID, handling_mode: 'bulk_approve' }]);
    assert.equal(outageRequest.url.searchParams.get('school_id'), `eq.${SCHOOL_ID}`);
  } finally {
    global.fetch = originalFetch;
  }
});

test('offline sync auto-approves only the active user’s own pending offline punch on an auto outage day', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock, setOutageMode } = mockFetch();
  setOutageMode('auto_approve');
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'POST',
      headers: { 'x-satria-session': 'teacher-session' },
      query: { action: 'offline-outage-sync' },
      body: { attendance_id: ATTENDANCE_IDS[0] },
    });
    const attendanceLookup = requests.find(({ url, method }) =>
      url.pathname === '/rest/v1/attendance' && method === 'GET'
    );
    const patch = requests.find(({ url, method }) =>
      url.pathname === '/rest/v1/attendance' && method === 'PATCH'
    );
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.approved, true);
    assert.equal(attendanceLookup.url.searchParams.get('user_id'), 'eq.admin-user');
    assert.equal(attendanceLookup.url.searchParams.get('is_offline'), 'eq.true');
    assert.equal(JSON.parse(patch.options.body).approved_by, ADMIN_ID);
  } finally {
    global.fetch = originalFetch;
  }
});

test('offline sync does not auto-approve records on a bulk-review outage day', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock, setOutageMode } = mockFetch();
  setOutageMode('bulk_approve');
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'POST',
      headers: { 'x-satria-session': 'teacher-session' },
      query: { action: 'offline-outage-sync' },
      body: { attendance_id: ATTENDANCE_IDS[0] },
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.approved, false);
    assert.equal(requests.some(({ url, method }) => url.pathname === '/rest/v1/attendance' && method === 'PATCH'), false);
  } finally {
    global.fetch = originalFetch;
  }
});
