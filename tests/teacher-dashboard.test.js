const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname, '../js/teacher-dashboard.js'), 'utf8');

function dashboard(openForm) {
  const nodes = new Map();
  const toasts = [];
  let requiredRoles = [];
  const context = {
    window: { addEventListener() {} }, console, setTimeout, clearTimeout, clearInterval, setInterval: (fn, ms) => setInterval(fn, ms).unref(), navigator: { onLine: false },
    SatriaOfflinePunch: { getCache: async () => null, setCache: async () => {}, syncPending: async () => ({ synced: 0 }), countPending: async () => 0, getPunchContext: async () => ({ locations: [{ id: 'cached' }] }) },
    SatriaMap: { init() {}, addAllLocations() {}, addUserMarker() {} },
    SatriaGeofencing: { startWatching() {}, getCurrentPosition: async () => { throw new Error('gps'); } },
    SatriaIcons: new Proxy({}, { get: () => () => '' }),
    SatriaLocationTracker: { start() {} },
    SatriaTeacherShell: { initChrome() {}, updateLocationSummary() {}, setupPullRefresh() {} },
    SatriaNotifications: { requestPermission() {} },
    SatriaAuth: { requireAuth: (roles) => { requiredRoles = roles; return true; }, getUser: () => ({ id: 'test-user', nama: 'Test' }) },
    satriaDB: { init: () => ({}), getNotifications: async () => [], getActiveLocations: async () => [] },
    SatriaPunch: { primeOfflineContext: async () => true },
    SatriaUtils: { skeletonLines: () => '', formatTime: () => '08:15', formatDateShort: () => 'Jum', titleCase: x => x, getInitials: () => 'T', showToast: text => toasts.push(text) },
    SatriaLeave: { openForm },
    document: {
      querySelectorAll() { return []; },
      querySelector() { return null; },
      getElementById(id) {
        if (!nodes.has(id)) nodes.set(id, { disabled: false, addEventListener(event, fn) { this[event] = fn; } });
        return nodes.get(id);
      },
    },
  };
  vm.runInNewContext(code, context);
  const app = context.window.SatriaTeacherDashboard;
  app.mountIcons = () => {};
  app.loadBranding = () => new Promise(() => {}); // Simulate a stalled network before GPS setup.
  let refreshes = 0;
  app.refresh = async () => { refreshes++; };
  app.init();
  return { app, context, nodes, button: nodes.get('btn-maklum-status'), toasts, refreshes: () => refreshes, requiredRoles };
}

test('appointed school admins are allowed through the punch dashboard auth gate', () => {
  const state = dashboard(async () => true);
  assert.deepEqual(Array.from(state.requiredRoles), ['guru', 'admin', 'admin_school', 'system_admin']);
});

test('leave form opens while dashboard loading is stalled; cancellation enables button', async () => {
  let openedFor;
  const state = dashboard(async id => { openedFor = id; return false; });
  assert.equal(typeof state.button.click, 'function');
  await state.button.click();
  assert.equal(openedFor, 'test-user');
  assert.equal(state.button.disabled, false);
  assert.equal(state.refreshes(), 0);
});

test('leave form failure shows feedback and enables retry', async () => {
  const state = dashboard(async () => { throw new Error('Test failure'); });
  await state.button.click();
  assert.deepEqual(state.toasts, ['Test failure']);
  assert.equal(state.button.disabled, false);
});

test('successful leave form still refreshes dashboard', async () => {
  const state = dashboard(async () => true);
  await state.button.click();
  assert.equal(state.refreshes(), 1);
  assert.equal(state.button.disabled, false);
});

test('clock and punch buttons are set up even when the network is stalled', async () => {
  const state = dashboard(async () => true);
  await new Promise((resolve) => setImmediate(resolve));
  const clock = state.nodes.get('clock');
  assert.equal(clock.textContent, '08:15');
});

test('offline loadLocations falls back to the cached punch context', async () => {
  const state = dashboard(async () => true);
  const locations = await state.app.loadLocations('test-user');
  assert.deepEqual(locations, [{ id: 'cached' }]);
});

test('offline locations come from the dedicated location cache before the punch context', async () => {
  const state = dashboard(async () => true);
  const stored = new Map([['locations:test-user', { value: [{ id: 'own-cache' }] }]]);
  state.context.SatriaOfflinePunch.getCache = async (key) => stored.get(key) || null;
  assert.deepEqual(await state.app.loadLocations('test-user'), [{ id: 'own-cache' }]);
});
