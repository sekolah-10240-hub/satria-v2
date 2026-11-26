const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('super admin errors are displayed outside the dashboard-only section', () => {
  const source = fs.readFileSync('admin-panel/src/app/super-admin/page.tsx', 'utf8');
  const content = source.slice(source.indexOf('return <main className='));
  const alert = content.indexOf('{error && <p role="alert"');
  const dashboard = content.indexOf('{!section && <>');
  assert.ok(alert >= 0);
  assert.ok(dashboard > alert);
});
