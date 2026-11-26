const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appDirectory = path.join(__dirname, '../admin-panel/src/app');
const sidebarPath = path.join(__dirname, '../admin-panel/src/components/layout/sidebar.tsx');
const sidebarMenu = fs.readFileSync(sidebarPath, 'utf8').split('export function Sidebar()')[0];
const menuRoutes = [...sidebarMenu.matchAll(/href:\s*'([^']+)'/g)].map(([, href]) => href);

test('every Admin Panel menu link has a page route', () => {
  assert.ok(menuRoutes.length > 0, 'Sidebar menu routes were not found.');
  for (const href of menuRoutes) {
    const pagePath = path.join(appDirectory, '(admin)', href.slice(1), 'page.tsx');
    assert.ok(fs.existsSync(pagePath), `Sidebar link ${href} does not have a page route.`);
  }
});

test('emergency requests are accessible from the Admin Panel menu', () => {
  assert.ok(menuRoutes.includes('/emergency-requests'));
});
