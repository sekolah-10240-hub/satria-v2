const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
const handler = require('../api/_lib/admin-data');

function response() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end(value) { this.body = value; return this; },
  };
}

test('system admin with school-admin flag can read devices within its own school', async t => {
  const schoolId = '12345678-1234-1234-1234-123456789012';
  const requestedUrls = [];
  t.mock.method(global, 'fetch', async url => {
    const requestUrl = String(url);
    requestedUrls.push(requestUrl);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?select=id&school_id=')) {
      return new Response(JSON.stringify([{ id: 'teacher-1' }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{
        id: 'admin-1',
        role: 'system_admin',
        status: 'aktif',
        school_id: schoolId,
        school_admin_access: true,
      }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?')) {
      return new Response(JSON.stringify([{ id: schoolId, status: 'active' }]), { status: 200 });
    }
    return new Response(JSON.stringify([{ id: 'device-1' }]), { status: 200 });
  });

  const res = response();
  await handler({
    method: 'GET',
    query: { data_path: 'devices?select=*,users(nama)' },
    headers: { 'x-satria-admin-session': 'valid-session' },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), [{ id: 'device-1' }]);
  const devicesUrl = requestedUrls.find(url => url.includes('/rest/v1/devices?'));
  assert.ok(devicesUrl);
  const params = new URL(devicesUrl).searchParams;
  assert.equal(params.get('user_id'), 'in.(teacher-1)');
  assert.equal(params.has('school_id'), false);
});

test('school system admin can manage locations and devices only within its school', async t => {
  const schoolId = '12345678-1234-1234-1234-123456789012';
  const requests = [];
  let role = 'admin';
  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    requests.push({ url: requestUrl, options });
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      if (requestUrl.includes('select=id&school_id=')) {
        return new Response(JSON.stringify([{ id: 'teacher-1' }]), { status: 200 });
      }
      return new Response(JSON.stringify([{ id: 'admin-1', role, status: 'aktif', school_id: schoolId }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?')) {
      return new Response(JSON.stringify([{ id: schoolId, status: 'active' }]), { status: 200 });
    }
    return new Response(JSON.stringify([{ id: 'record-1' }]), { status: 200 });
  });

  const operations = [
    { method: 'POST', path: 'locations', body: { nama_lokasi: 'Lokasi ujian' } },
    { method: 'PATCH', path: 'locations?id=eq.location-1', body: { radius_meter: 150 } },
    { method: 'GET', path: 'devices?select=*,users(nama)' },
    { method: 'PATCH', path: 'devices?id=eq.device-1', body: { status: 'tidak_aktif' } },
    { method: 'DELETE', path: 'devices?id=eq.device-1&status=eq.tidak_aktif' },
  ];

  for (role of ['admin', 'school_admin']) {
    for (const operation of operations) {
      const res = response();
      await handler({
        method: operation.method,
        query: { data_path: operation.path },
        headers: { 'x-satria-admin-session': 'valid-session' },
        body: operation.body,
      }, res);
      assert.equal(res.statusCode, 200, `${role}: ${operation.method} ${operation.path} should succeed`);
      const upstream = requests.at(-1);
      assert.match(upstream.url, new RegExp(`/rest/v1/${operation.path.split('?')[0]}(?:\\?|$)`));
      if (operation.path.startsWith('devices')) {
        const upstreamParams = new URL(upstream.url).searchParams;
        assert.equal(upstreamParams.get('user_id'), 'in.(teacher-1)');
        assert.equal(upstreamParams.has('school_id'), false);
        if (operation.method === 'PATCH') assert.equal(JSON.parse(upstream.options.body).school_id, undefined);
      } else {
        assert.match(upstream.url, new RegExp(`school_id=eq\\.${schoolId}`));
        if (operation.method === 'POST') assert.equal(JSON.parse(upstream.options.body).school_id, schoolId);
      }
    }
  }

  role = 'super_admin';
  const superAdminResponse = response();
  await handler({
    method: 'POST',
    query: { data_path: 'locations' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { nama_lokasi: 'Lokasi semua sekolah' },
  }, superAdminResponse);
  assert.equal(superAdminResponse.statusCode, 200);
  assert.doesNotMatch(requests.at(-1).url, /school_id=/);
  assert.equal(JSON.parse(requests.at(-1).options.body).school_id, undefined);
});

test('restricted school admin cannot write locations or devices', async t => {
  t.mock.method(global, 'fetch', async url => {
    const requestUrl = String(url);
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{ id: 'admin-1', role: 'admin_school', status: 'aktif', school_id: 'school-1' }]), { status: 200 });
    }
    return new Response(JSON.stringify([{ id: 'school-1', status: 'active' }]), { status: 200 });
  });

  for (const path of ['locations', 'devices?id=eq.device-1']) {
    const res = response();
    await handler({
      method: path === 'locations' ? 'POST' : 'PATCH',
      query: { data_path: path },
      headers: { 'x-satria-admin-session': 'valid-session' },
      body: path === 'locations' ? { nama_lokasi: 'Lokasi ujian' } : { status: 'tidak_aktif' },
    }, res);
    assert.equal(res.statusCode, 403);
  }
});

test('restricted school admin can only create leave records for users in their school', async t => {
  const requests = [];
  let targetUserInSchool = false;
  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    requests.push({ url: requestUrl, options });
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }]), { status: 200 });
    }
    if (requestUrl.includes('/users?select=id,nama,role,status,school_id,school_admin_access')) {
      return new Response(JSON.stringify([{
        id: 'admin-1', role: 'admin_school', status: 'aktif', school_id: 'school-1',
      }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?')) {
      return new Response(JSON.stringify([{ id: 'school-1', status: 'active' }]), { status: 200 });
    }
    if (requestUrl.includes('/users?select=id&')) {
      return new Response(JSON.stringify(targetUserInSchool ? [{ id: 'teacher-1' }] : []), { status: 200 });
    }
    return new Response(JSON.stringify([{ id: 'leave-1' }]), { status: 200 });
  });

  const handler = require('../api/admin/leave');
  const req = {
    method: 'POST',
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { user_id: 'teacher-1', jenis: 'cuti', tarikh_mula: '2026-10-22', tarikh_tamat: '2026-10-22' },
  };
  const makeResponse = () => ({
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  });

  const denied = makeResponse();
  await handler(req, denied);
  assert.equal(denied.statusCode, 403);
  assert.equal(requests.some(request => request.options.method === 'POST'), false);

  targetUserInSchool = true;
  const allowed = makeResponse();
  await handler(req, allowed);
  assert.equal(allowed.statusCode, 200);
  const createRequest = requests.findLast(request => request.options.method === 'POST');
  assert.equal(JSON.parse(createRequest.options.body).school_id, 'school-1');
});

test('account request schema error points admins to the required migration', () => {
  const { errorResponse } = require('../api/_lib/account-requests');
  const res = response();
  errorResponse(res, new Error('column account_requests.school_id does not exist'));
  assert.equal(res.statusCode, 503);
  assert.match(res.body.error, /migrate-admin-school-role\.sql/);
});
