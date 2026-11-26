const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
const handleAdminData = require('../api/_lib/admin-data');
const { requireAdmin, isSchoolScopedAdmin } = require('../api/_lib/supabase-admin');
const handleAccountRequests = require('../api/admin/account-requests');

const schoolId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

function mockSession(t, role) {
  const requests = [];
  t.mock.method(global, 'fetch', async url => {
    const requestUrl = String(url);
    requests.push(requestUrl);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{ id: 'admin-1', role, status: 'aktif', school_id: null }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?')) {
      return new Response(JSON.stringify([{ id: schoolId, name: 'Sekolah Dipilih', status: 'suspended' }]), { status: 200 });
    }
    throw new Error(`Unexpected upstream request: ${requestUrl}`);
  });
  return requests;
}

test('Super Admin context is validated and scopes school operations', async t => {
  const requests = mockSession(t, 'super_admin');
  const admin = await requireAdmin({
    headers: {
      'x-satria-admin-session': 'valid-session',
      'x-satria-school-context': schoolId,
    },
  });

  assert.equal(admin.school_id, schoolId);
  assert.equal(admin.school_name, 'Sekolah Dipilih');
  assert.equal(admin.school_context, true);
  assert.equal(isSchoolScopedAdmin(admin), true);
  assert.ok(requests.some(url => url.includes(`id=eq.${schoolId}`)));
});

test('School selection cannot be requested by a school admin', async t => {
  mockSession(t, 'system_admin');
  await assert.rejects(
    requireAdmin({
      headers: {
        'x-satria-admin-session': 'valid-session',
        'x-satria-school-context': schoolId,
      },
    }),
    { message: 'Hanya Super Admin boleh memilih konteks sekolah.', status: 403 },
  );
});

test('special school admin receives full system-admin access within its own school', async t => {
  const requests = [];
  t.mock.method(global, 'fetch', async url => {
    const requestUrl = String(url);
    requests.push(requestUrl);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{
        id: 'admin-1',
        role: 'guru',
        status: 'aktif',
        school_id: schoolId,
        school_admin_access: true,
      }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?')) {
      return new Response(JSON.stringify([{ id: schoolId, status: 'active' }]), { status: 200 });
    }
    if (requestUrl.includes('/school_calendar?')) {
      return new Response('[]', { status: 200 });
    }
    throw new Error(`Unexpected upstream request: ${requestUrl}`);
  });

  const admin = await requireAdmin({ headers: { 'x-satria-admin-session': 'valid-session' } });
  assert.equal(admin.role, 'system_admin');
  assert.equal(admin.school_id, schoolId);
  assert.equal(isSchoolScopedAdmin(admin), true);

  const calendarResponse = {
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
  const handleCalendar = require('../api/admin/calendar');
  await handleCalendar({
    method: 'GET',
    query: { year: '2026' },
    headers: { 'x-satria-admin-session': 'valid-session' },
  }, calendarResponse);

  assert.equal(calendarResponse.statusCode, 200);
  assert.ok(requests.some(url => url.includes(`school_id.eq.${schoolId}`)));
});

test('An invalid school-context identifier is rejected', async t => {
  mockSession(t, 'super_admin');
  await assert.rejects(
    requireAdmin({
      headers: {
        'x-satria-admin-session': 'valid-session',
        'x-satria-school-context': 'not-a-school-id',
      },
    }),
    { message: 'Sekolah yang dipilih tidak sah.', status: 400 },
  );
});

test('Super Admin without a selected school retains global access', async t => {
  mockSession(t, 'super_admin');
  const admin = await requireAdmin({ headers: { 'x-satria-admin-session': 'valid-session' } });
  assert.equal(admin.school_id, null);
  assert.equal(admin.school_context, undefined);
  assert.equal(isSchoolScopedAdmin(admin), false);
});

test('Admin data proxy applies the selected school filter server-side', async t => {
  let upstreamUrl = '';
  t.mock.method(global, 'fetch', async url => {
    const requestUrl = String(url);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?select=id,nama,role,status,school_id,school_admin_access&id=eq.')) {
      return new Response(JSON.stringify([{ id: 'admin-1', role: 'super_admin', status: 'aktif', school_id: null }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?select=id,name,status&id=eq.')) {
      return new Response(JSON.stringify([{ id: schoolId, name: 'Sekolah Dipilih', status: 'active' }]), { status: 200 });
    }
    if (requestUrl.includes('/rest/v1/users?')) {
      upstreamUrl = requestUrl;
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error(`Unexpected upstream request: ${requestUrl}`);
  });
  const res = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end(value) { this.body = value; return this; },
  };

  await handleAdminData({
    method: 'GET',
    query: { data_path: 'users?select=id' },
    headers: {
      'x-satria-admin-session': 'valid-session',
      'x-satria-school-context': schoolId,
    },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.match(upstreamUrl, new RegExp(`school_id=eq.${schoolId}`));
});

test('School directory stays in context and global school changes are blocked', async t => {
  const requests = [];
  t.mock.method(global, 'fetch', async url => {
    const requestUrl = String(url);
    requests.push(requestUrl);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{ id: 'admin-1', role: 'super_admin', status: 'aktif', school_id: null }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?')) {
      return new Response(JSON.stringify([{ id: schoolId, name: 'Sekolah Dipilih' }]), { status: 200 });
    }
    throw new Error(`Unexpected upstream request: ${requestUrl}`);
  });
  const makeResponse = () => ({
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  });
  const headers = {
    'x-satria-admin-session': 'valid-session',
    'x-satria-school-context': schoolId,
  };
  const directoryResponse = makeResponse();

  await handleAccountRequests({
    method: 'GET',
    query: { type: 'schools' },
    headers,
  }, directoryResponse);
  assert.equal(directoryResponse.statusCode, 200);
  assert.ok(requests.some(url => url.includes(`id=eq.${schoolId}`)));

  const writeResponse = makeResponse();
  await handleAccountRequests({
    method: 'POST',
    query: { type: 'schools' },
    headers,
    body: { action: 'create', name: 'Sekolah Baharu' },
  }, writeResponse);
  assert.equal(writeResponse.statusCode, 403);
});
