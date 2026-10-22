const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname, '../js/teacher-dashboard.js'), 'utf8');

function dashboard(openForm) {
  const nodes = new Map();
  const toasts = [];
  const context = {
    window: {}, console,
    SatriaAuth: { requireAuth: () => true, getUser: () => ({ id: 'test-user', nama: 'Test' }) },
    satriaDB: { init: () => ({}) },
    SatriaPunch: { primeOfflineContext: async () => true },
    SatriaUtils: { titleCase: x => x, getInitials: () => 'T', showToast: text => toasts.push(text) },
    SatriaLeave: { openForm },
    document: {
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
  return { button: nodes.get('btn-maklum-status'), toasts, refreshes: () => refreshes };
}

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
