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
