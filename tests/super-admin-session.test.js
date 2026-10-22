const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
const handler = require('../api/admin/session');

function response() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() { return this; },
  };
}

test('Super Admin can authenticate through the Super Admin portal', async t => {
  const requests = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    requests.push({ url: String(url), options });
    if (options.method === 'POST') return new Response('[]', { status: 201 });
    return new Response(JSON.stringify([{
      id: 'user-1',
      nama: 'Super Admin',
      no_kp: '800101015432',
      jawatan: 'Pentadbir Sistem',
      role: 'super_admin',
      status: 'aktif',
      school_id: null,
      school_admin_access: false,
    }]), { status: 200 });
  });

  const res = response();
  await handler({
    method: 'POST',
    headers: {},
    body: { no_kp: '800101015432', portal: 'super_admin' },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.user.role, 'super_admin');
  assert.ok(res.body.token);
  assert.equal(requests.length, 2);
});

test('school administrator cannot authenticate through the Super Admin portal', async t => {
  t.mock.method(global, 'fetch', async () => new Response(JSON.stringify([{
    id: 'user-2',
    nama: 'School Admin',
    no_kp: '800101015432',
    jawatan: 'Pentadbir Sekolah',
    role: 'school_admin',
    status: 'aktif',
    school_id: 'school-1',
    school_admin_access: false,
  }]), { status: 200 }));

  const res = response();
  await handler({
    method: 'POST',
    headers: {},
    body: { no_kp: '800101015432', portal: 'super_admin' },
  }, res);

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.error, 'Akaun ini bukan Super Admin.');
});
