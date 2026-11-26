const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('role-sensitive API blocks self promotion and non-system appointment', () => {
  const source = fs.readFileSync('api/admin/users.js', 'utf8');
  assert.match(source, /input\.user_id === admin\.id/);
  assert.match(source, /admin\.role === 'system_admin'/);
  assert.doesNotMatch(source, /admin\.role === 'guru' && admin\.school_admin_access === true/);
});

test('role update API enforces target school, super protection and self role change block', () => {
  const source = fs.readFileSync('api/admin/users.js', 'utf8');
  assert.match(source, /input\.id === admin\.id && updates\.role !== undefined/);
  assert.match(source, /existing\[0\]\.role === 'super_admin'/);
  assert.match(source, /existing\[0\]\.role === 'system_admin'/);
  assert.match(source, /schoolScope = isSchoolScopedAdmin\(admin\)/);
});

test('authorization does not cache role-sensitive admin sessions', () => {
  const source = fs.readFileSync('api/_lib/supabase-admin.js', 'utf8');
  assert.doesNotMatch(source, /AUTH_CACHE_TTL_MS|getAuthCache|setAuthCache|authCache/);
});

test('users RLS migration removes public insert update and delete policies', () => {
  const source = fs.readFileSync('supabase/fix-users-rls-custom-auth.sql', 'utf8');
  assert.match(source, /DROP POLICY IF EXISTS "custom_auth_users_insert"/);
  assert.match(source, /DROP POLICY IF EXISTS "custom_auth_users_update"/);
  assert.match(source, /DROP POLICY IF EXISTS "custom_auth_users_delete"/);
  assert.doesNotMatch(source, /WITH CHECK \(true\)/);
});
