const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('../admin-panel/node_modules/typescript');

test('System Admin can write through the school-scoped admin data proxy', () => {
  const source = fs.readFileSync('admin-panel/src/lib/permissions.ts', 'utf8');
  const context = { exports: {} };
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context);
  const allow = context.exports.allowDirectRequest;
  for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) {
    assert.equal(allow({ role: 'guru', school_admin_access: true }, method), false);
    assert.equal(allow({ role: 'admin_school' }, method), false);
    assert.equal(allow(null, method), false);
    assert.equal(allow({ role: 'admin' }, method), true);
    assert.equal(allow({ role: 'school_admin' }, method), true);
    assert.equal(allow({ role: 'system_admin' }, method), true);
    assert.equal(allow({ role: 'super_admin' }, method), true);
  }
  assert.equal(allow({ role: 'guru' }, 'GET'), true);
  assert.equal(allow(null, 'HEAD'), true);
});

test('only appointed Pentadbir Sekolah accounts use the restricted panel routes', () => {
  const source = fs.readFileSync('admin-panel/src/lib/auth.ts', 'utf8');
  const context = { exports: {}, process: { env: { NODE_ENV: 'test' } }, window: {} };
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context);
  const { isRestrictedSchoolAdminUser, RESTRICTED_SCHOOL_ADMIN_ROUTES } = context.exports;
  assert.equal(isRestrictedSchoolAdminUser({ role: 'admin' }), false);
  assert.equal(isRestrictedSchoolAdminUser({ role: 'school_admin' }), false);
  assert.equal(isRestrictedSchoolAdminUser({ role: 'super_admin' }), false);
  assert.equal(isRestrictedSchoolAdminUser({ role: 'admin_school', school_admin_access: false }), true);
  assert.equal(isRestrictedSchoolAdminUser({ role: 'guru', school_admin_access: true }), true);
  assert.deepEqual(Array.from(RESTRICTED_SCHOOL_ADMIN_ROUTES), [
    '/users', '/account-requests', '/attendance', '/work-hours', '/teacher-locations', '/leave',
  ]);
});

test('management appears immediately before profile only for appointed active users', () => {
  let user;
  const context = {
    window: {}, SatriaAuth: { getUser: () => user, getAdminPanelUrl: () => 'https://admin.example.com' },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('js/icons.js', 'utf8') + '\n' + fs.readFileSync('js/teacher-shell.js', 'utf8') + '\nthis.shell = SatriaTeacherShell;', context);
  for (const renderer of ['renderDesktopNav', 'renderBottomNav']) {
    user = { role: 'guru', status: 'aktif', school_admin_access: true };
    const html = context.shell[renderer]('home');
    assert.ok(html.includes('Pengurusan'));
    assert.ok(html.indexOf('Pengurusan') < html.indexOf('Profil'));
    user = { role: 'guru', status: 'aktif', school_admin_access: false };
    assert.ok(!context.shell[renderer]('home').includes('Pengurusan'));
    user.school_admin_access = true;
    user.status = 'tidak_aktif';
    assert.ok(!context.shell[renderer]('home').includes('Pengurusan'));
  }
});

test('access endpoint validates the stored role and denies school-admin user mutations', async (t) => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
  let role = 'guru';
  let appointed = true;
  let schoolId = 'school-1';
  let writes = 0;
  t.mock.method(global, 'fetch', async (url, options) => {
    if (options.method && options.method !== 'GET') writes++;
    const data = url.includes('/sessions?')
      ? [{user_id:'user-1', expires_at:'2099-01-01'}]
      : url.includes('/schools?')
        ? [{id:schoolId, status:'active'}]
        : [{id:'user-1', role, status:'aktif', school_admin_access:appointed, school_id:schoolId}];
    return new Response(JSON.stringify(data), {status:200});
  });
  const handler = require('../api/admin/users');
  async function run(method, query = {}) {
    const res = {setHeader(){}, status(code){this.code=code; return this;}, json(data){this.data=data;}};
    await handler({method, query, headers:{'x-satria-admin-session':'test-token'}, body:{}}, res);
    return res;
  }
  assert.equal((await run('GET', {mode:'access'})).code, 200);
  assert.equal((await run('POST')).code, 403);
  appointed = false;
  assert.equal((await run('GET', {mode:'access'})).code, 403);
  role = 'school_admin';
  schoolId = 'school-1';
  assert.equal((await run('GET', {mode:'access'})).code, 200);
  schoolId = null;
  assert.equal((await run('GET', {mode:'access'})).code, 403);
  role = 'super_admin';
  assert.equal((await run('GET', {mode:'access'})).code, 200);
  assert.equal(writes, 0);
});

test('System Admin can edit a user name only within its own school', async (t) => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
  const schoolId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const targetId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const requests = [];
  let targetInSchool = true;
  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    requests.push({ url: requestUrl, options });
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: 'admin-1', expires_at: '2099-01-01' }]), { status: 200 });
    }
    if (requestUrl.includes('/schools?')) {
      return new Response(JSON.stringify([{ id: schoolId, status: 'active' }]), { status: 200 });
    }
    if (requestUrl.includes('users?select=id,nama,role,status,school_id')) {
      return new Response(JSON.stringify([{ id: 'admin-1', role: 'system_admin', status: 'aktif', school_id: schoolId }]), { status: 200 });
    }
    if (requestUrl.includes(`users?select=id,role,school_id&id=eq.${targetId}`)) {
      return new Response(JSON.stringify(targetInSchool ? [{ id: targetId, role: 'guru', school_id: schoolId }] : []), { status: 200 });
    }
    if (options.method === 'PATCH') {
      return new Response(JSON.stringify([{ id: targetId, nama: 'Nama Baharu', role: 'guru', status: 'aktif', school_id: schoolId }]), { status: 200 });
    }
    throw new Error(`Unexpected request: ${requestUrl}`);
  });

  const handler = require('../api/admin/users');
  const res = {
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({
    method: 'POST',
    query: { action: 'update-user' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { id: targetId, user: { nama: 'Nama Baharu' } },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.nama, 'Nama Baharu');
  const update = requests.find(({ options }) => options.method === 'PATCH');
  assert.ok(update);
  assert.match(update.url, new RegExp(`school_id=eq\\.${schoolId}`));
  assert.deepEqual(JSON.parse(update.options.body), { nama: 'Nama Baharu' });

  targetInSchool = false;
  const outsideSchoolResponse = {
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({
    method: 'POST',
    query: { action: 'update-user' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { id: targetId, user: { nama: 'Nama Tidak Dibenarkan' } },
  }, outsideSchoolResponse);

  assert.equal(outsideSchoolResponse.statusCode, 404);
  assert.equal(requests.filter(({ options }) => options.method === 'PATCH').length, 1);
});

test('school-admin checkbox updates its access flag without changing the user role', async (t) => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
  const adminId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const targetId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const requests = [];
  t.mock.method(global, 'fetch', async (input, options = {}) => {
    const url = new URL(input);
    const method = options.method || 'GET';
    requests.push({ url, method, body: options.body ? JSON.parse(options.body) : null });

    if (url.pathname.endsWith('/sessions')) {
      return new Response(JSON.stringify([{ user_id: adminId, expires_at: '2999-01-01T00:00:00.000Z' }]), { status: 200 });
    }
    if (url.pathname.endsWith('/users') && method === 'GET' && url.searchParams.get('id') === `eq.${adminId}`) {
      return new Response(JSON.stringify([{
        id: adminId, nama: 'Super Admin', role: 'super_admin', status: 'aktif', school_id: null,
      }]), { status: 200 });
    }
    if (url.pathname.endsWith('/users') && method === 'GET' && url.searchParams.get('id') === `eq.${targetId}`) {
      return new Response(JSON.stringify([{
        id: targetId, role: 'guru', school_id: 'school-1',
      }]), { status: 200 });
    }
    if (url.pathname.endsWith('/users') && method === 'PATCH') {
      return new Response(JSON.stringify([{
        id: targetId, nama: 'Guru', role: 'guru', status: 'aktif', school_id: 'school-1',
      }]), { status: 200 });
    }
    throw new Error(`Unexpected request: ${method} ${url}`);
  });

  const handler = require('../api/admin/users');
  const res = {
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({
    method: 'POST',
    query: { action: 'update-user' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { id: targetId, user: { school_admin_access: true } },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.role, 'guru');
  assert.deepEqual(requests.find(request => request.method === 'PATCH').body, { school_admin_access: true });

  const revokeRes = {
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({
    method: 'POST',
    query: { action: 'update-user' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { id: targetId, user: { school_admin_access: false } },
  }, revokeRes);

  assert.equal(revokeRes.statusCode, 200);
  assert.deepEqual(requests.filter(request => request.method === 'PATCH')[1].body, { school_admin_access: false });

  const roleChangeRes = {
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({
    method: 'POST',
    query: { action: 'update-user' },
    headers: { 'x-satria-admin-session': 'valid-session' },
    body: { id: targetId, user: { role: 'admin_school', school_admin_access: true } },
  }, roleChangeRes);

  assert.equal(roleChangeRes.statusCode, 400);
  assert.equal(requests.filter(request => request.method === 'PATCH').length, 2);
});
