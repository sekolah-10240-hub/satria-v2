const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = fs.readFileSync(
  path.join(__dirname, '../supabase/fix-school-admin-request-status-constraint.sql'),
  'utf8',
);

test('automatic approvals may omit a reviewer only after creating the admin user', () => {
  assert.match(migration, /status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL/);
  assert.match(migration, /status IN \('approved', 'rejected'\)\s+AND reviewed_at IS NOT NULL/);
  assert.match(migration, /reviewed_by IS NOT NULL\s+OR \(status = 'approved' AND created_user_id IS NOT NULL\)/);
});

test('rejections still require a reviewer', () => {
  assert.match(migration, /status = 'approved' AND created_user_id IS NOT NULL/);
  assert.doesNotMatch(migration, /status = 'rejected' AND created_user_id IS NOT NULL/);
});
