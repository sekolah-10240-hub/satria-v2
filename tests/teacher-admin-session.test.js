const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function authFor(role, schoolAdminAccess = false) {
  const values = new Map([
    ['satria_user', JSON.stringify({ id: 'user-1', role, school_admin_access: schoolAdminAccess })],
    ['satria_session', JSON.stringify({ userId: 'user-1', token: 'teacher-token' })],
    ['satria_admin_user', JSON.stringify({ id: 'user-1', sessionToken: 'admin-token' })],
  ]);
  const location = {
    pathname: '/index.html',
    href: '',
    replace(value) { this.href = value; },
  };
  const context = {
    window: { location },
    localStorage: {
      getItem: key => values.get(key) || null,
      setItem: (key, value) => values.set(key, value),
      removeItem: key => values.delete(key),
    },
    SATRIA_CONFIG: { app: { adminPanelUrl: 'https://admin.example.com' } },
  };
  vm.runInNewContext(fs.readFileSync('js/auth.js', 'utf8') + '\nthis.auth = SatriaAuth;', context);
  return { auth: context.auth, values, location };
}

const teacherPages = [
  'js/teacher-dashboard.js',
  'pages/teacher/history.html',
  'pages/teacher/profile.html',
  'pages/teacher/notifications.html',
];

test('school admins keep their teacher and admin sessions across all teacher page guards', () => {
  for (const [role, access] of [
    ['system_admin', false],
    ['school_admin', false],
    ['admin_school', false],
    ['guru', true],
  ]) {
    const { auth, values, location } = authFor(role, access);
    const teacherSession = values.get('satria_session');
    const adminSession = values.get('satria_admin_user');
    auth.redirectByRole();
    assert.equal(location.href, '/pages/teacher/dashboard.html', role);
    for (const page of teacherPages) {
      const source = fs.readFileSync(page, 'utf8');
      const match = source.match(/SatriaAuth\.requireAuth\((\[[^\]]+\])\)/);
      assert.ok(match, `${page} must have an auth guard`);
      location.href = '';
      location.pathname = page === 'js/teacher-dashboard.js'
        ? '/pages/teacher/dashboard.html'
        : `/${page}`;
      const roles = vm.runInNewContext(match[1]);
      assert.equal(auth.requireAuth(roles), true, `${role}: ${page}`);
      assert.equal(location.href, '', `${role}: ${page}`);
      assert.equal(values.get('satria_session'), teacherSession);
      assert.equal(values.get('satria_admin_user'), adminSession);
    }
  }
});

test('existing ordinary admin and super admin login redirects remain unchanged', () => {
  for (const role of ['admin', 'super_admin']) {
    const { auth, location } = authFor(role);
    auth.redirectByRole();
    assert.equal(location.href, 'https://admin.example.com/login', role);
  }
});
