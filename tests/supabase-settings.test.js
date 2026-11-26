const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '../js/supabase-client.js'), 'utf8');
const authCode = fs.readFileSync(path.join(__dirname, '../js/auth.js'), 'utf8');

test('settings are fetched and cached separately for each logged-in school', async () => {
  const requests = [];
  let currentUser = { school_id: 'school-semop' };
  const db = {
    from(table) {
      const request = { table, schoolId: null };
      requests.push(request);
      return {
        select() { return this; },
        eq(column, value) {
          assert.equal(column, 'school_id');
          request.schoolId = value;
          return this;
        },
        limit() { return this; },
        async single() {
          return { data: { school_name: request.schoolId || 'global' } };
        },
      };
    },
  };
  const context = {
    window: { SatriaAuth: { getUser: () => currentUser } },
    SATRIA_CONFIG: { supabase: { url: 'https://example.supabase.co', anonKey: 'anon-key' } },
    supabase: { createClient: () => db },
    localStorage: { getItem: () => null },
    console,
  };
  vm.runInNewContext(code, context);
  const client = context.window.satriaDB;

  assert.equal((await client.getSettings()).school_name, 'school-semop');
  assert.equal((await client.getSettings()).school_name, 'school-semop');
  assert.equal((await client.getSettingsForOfflinePunch()).data.school_name, 'school-semop');
  currentUser = { school_id: 'school-tar' };
  assert.equal((await client.getSettings()).school_name, 'school-tar');

  assert.deepEqual(requests.map(request => request.schoolId), ['school-semop', 'school-semop', 'school-tar']);
});

async function loginWithDevice({ registered, registrationError = null }) {
  const calls = [];
  const storage = new Map();
  const context = {
    window: { location: {} },
    localStorage: {
      getItem(key) { return storage.get(key) || null; },
      setItem(key, value) { storage.set(key, value); },
      removeItem(key) { storage.delete(key); },
    },
    SatriaUtils: {
      generateDeviceId: () => 'new-device',
      updateLoading() {},
      getDeviceName: () => 'iPhone',
      getBrowserInfo: () => 'Safari',
    },
    satriaDB: {
      async isDeviceRegistered() { return registered; },
      async getSettings() { throw new Error('device quota must not be checked'); },
      async getDevicesByUser() { throw new Error('device quota must not be checked'); },
      async registerDevice(...args) { calls.push(['register', ...args]); return { error: registrationError }; },
      async createSession(...args) { calls.push(['session', ...args]); return 'session-token'; },
      refreshSessionClient() {},
      logAudit() {},
      createNotification() {},
    },
    console: { ...console, error() {} },
  };
  vm.runInNewContext(authCode, context);
  const login = vm.runInNewContext(`SatriaAuth.completeSession({
    id: 'teacher-1',
    school_id: 'school-semop',
    status: 'aktif',
    role: 'guru',
    nama: 'Guru Ujian'
  })`, context);
  return { login, calls };
}

test('login registers a new device without checking a device quota', async () => {
  const { login, calls } = await loginWithDevice({ registered: false });
  await login;
  assert.deepEqual(calls, [
    ['register', 'teacher-1', 'new-device', 'iPhone', 'Safari'],
    ['session', 'teacher-1', 'new-device'],
  ]);
});

test('login retains existing registered devices', async () => {
  const { login, calls } = await loginWithDevice({ registered: true });
  await login;
  assert.deepEqual(calls, [['session', 'teacher-1', 'new-device']]);
});

test('login reports device registration errors without creating a session', async () => {
  const { login, calls } = await loginWithDevice({ registered: false, registrationError: new Error('database unavailable') });
  await assert.rejects(login, /Pendaftaran peranti gagal/);
  assert.deepEqual(calls, [['register', 'teacher-1', 'new-device', 'iPhone', 'Safari']]);
});
