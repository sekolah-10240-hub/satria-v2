const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '../js/punch.js'), 'utf8');

function load({ online, serverRecords, pending = [] }) {
  const store = new Map();
  const auth = { getUser: () => ({ id: 'u1' }) };
  const context = {
    window: { SatriaAuth: auth }, SatriaAuth: auth, console, setTimeout, clearTimeout,
    navigator: { onLine: online },
    SatriaUtils: { getToday: () => '2026-10-23', hideLoading() {}, formatMasa: (t) => t },
    satriaDB: {
      getAttendanceForOfflineSync: async () => (
        serverRecords ? { data: serverRecords, error: null } : { data: [], error: new Error('network') }
      ),
    },
    SatriaOfflinePunch: {
      getPending: async () => pending,
      setCache: async (key, value) => { store.set(key, { value }); },
      getCache: async (key) => store.get(key) || null,
    },
  };
  vm.runInNewContext(code, context);
  return { punch: context.window.SatriaPunch, context, store };
}

const masuk = { punch_type: 'masuk_sekolah', status: 'hadir', masa: '07:00:00', tarikh: '2026-10-23' };

test('punch-in recorded online is still shown after the network drops', async () => {
  const online = load({ online: true, serverRecords: [masuk] });
  const first = await online.punch.getTodayStatus('u1');
  assert.equal(first.hasMasuk, true);

  // Same device storage, but now offline and the server cannot be reached.
  const offline = load({ online: false, serverRecords: null });
  offline.store.set(...[...online.store.entries()][0]);
  const second = await offline.punch.getTodayStatus('u1');
  assert.equal(second.hasMasuk, true);
  assert.equal(second.hasKeluar, false);
});

test('a failed server read falls back to the cached records', async () => {
  const state = load({ online: true, serverRecords: null });
  state.store.set('attendance-today:u1:2026-10-23', { value: [masuk] });
  const status = await state.punch.getTodayStatus('u1');
  assert.equal(status.hasMasuk, true);
});

test('pending offline punch-out is merged with the cached punch-in', async () => {
  const keluar = { punch_type: 'keluar_sekolah', status: 'hadir', masa: '13:50:00', tarikh: '2026-10-23' };
  const state = load({ online: false, serverRecords: null, pending: [{ record: keluar }] });
  state.store.set('attendance-today:u1:2026-10-23', { value: [masuk] });
  const status = await state.punch.getTodayStatus('u1');
  assert.equal(status.hasMasuk, true);
  assert.equal(status.hasKeluar, true);
});

test('no cache and no network still reports not punched in', async () => {
  const status = await load({ online: false, serverRecords: null }).punch.getTodayStatus('u1');
  assert.equal(status.hasMasuk, false);
});
