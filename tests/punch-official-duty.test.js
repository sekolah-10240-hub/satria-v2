const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup(records, { holiday = false, offline = false } = {}) {
  const saved = [];
  const storage = new Map([['satria:leave:u1', JSON.stringify(records)]]);
  const user = { id: 'u1', school_id: 'school-1', kategori: 'guru' };
  const locations = [{ id: 'loc1', nama_lokasi: 'Sekolah', radius_meter: 100 }];
  const punchContext = { settings: {}, deviceOk: true, deviceId: 'device1', userDetails: user, locations };
  const buttons = {
    masuk: { disabled: false, classList: { toggle() {} } },
    keluar: { disabled: false, classList: { toggle() {} } },
  };
  const context = {
    window: {}, console, setTimeout, clearTimeout,
    navigator: { onLine: !offline },
    localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
    document: {
      querySelector: selector => selector.includes('masuk') ? buttons.masuk : buttons.keluar,
      getElementById: () => null,
    },
    SatriaAuth: { getUser: () => user },
    SatriaUtils: {
      getToday: () => '2026-11-12', leaveTypeLabel: value => value,
      generateDeviceId: () => 'device1', showLoading() {}, updateLoading() {},
      hideLoading() {}, gpsDebugLog() {}, haptic() {}, showToast() {}, punchTypeLabel: value => value,
    },
    SatriaWebAuthn: { prefetchCredentials: async () => [], getCachedCredentials: () => [] },
    SatriaGeofencing: {
      getCurrentPosition: async () => ({ latitude: 1, longitude: 2, accuracy: 5 }),
      getLocationForPunchType: (_, locations) => locations,
      isWithinRadius: () => ({ within: true, distance: 0 }),
    },
    SatriaOfflinePunch: {
      cachePunchContext: async () => {}, getPunchContext: async () => punchContext,
      getPending: async () => [], getCache: async () => null, setCache: async () => {},
      savePending: async ({ record }) => saved.push(record),
    },
    satriaDB: {
      getSettingsForOfflinePunch: async () => ({ data: punchContext.settings }),
      checkDeviceForOfflinePunch: async () => ({ registered: true }),
      getUserByIdForOfflinePunch: async () => ({ data: user }),
      getActiveLocationsForOfflinePunch: async () => ({ data: locations }),
      createAttendance: async record => { saved.push(record); return { data: record, error: null }; },
      logAudit() {}, createNotification() {},
    },
  };
  context.window.SatriaHoliday = { getTodayFromCache: () => holiday ? { holiday: true, name: 'Cuti sekolah' } : null };
  for (const file of ['leave.js', 'punch.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js', file), 'utf8'), context);
  }
  return { punch: context.window.SatriaPunch, leave: context.window.SatriaLeave, buttons, saved };
}

const active = jenis => ({ jenis, tarikh_mula: '2026-11-10', tarikh_tamat: '2026-11-14' });

test('all official duties allow punch in and out, online and offline', async () => {
  for (const jenis of ['tugas_rasmi', 'mesyuarat', 'kursus', 'aktiviti_luar', 'lain_lain_urusan']) {
    for (const offline of [false, true]) {
      const { punch, buttons, saved } = setup([active(jenis)], { offline });
      assert.equal(punch.getBlocker({ id: 'u1', school_id: 'school-1' }), null);
      punch.applyPunchButtons({ hasMasuk: false, hasKeluar: false });
      assert.equal(buttons.masuk.disabled, false);
      assert.equal(buttons.keluar.disabled, true);
      await punch._execute('masuk_sekolah');
      punch.applyPunchButtons({ hasMasuk: true, hasKeluar: false });
      assert.equal(buttons.keluar.disabled, false);
      await punch._execute('keluar_sekolah');
      assert.deepEqual(saved.map(record => record.punch_type), ['masuk_sekolah', 'keluar_sekolah']);
    }
  }
});

test('a concurrent personal leave still blocks both punches even when duty is listed first', async () => {
  const { punch, leave } = setup([active('tugas_rasmi'), active('cuti_sakit')]);
  assert.equal(leave.getActiveFromCache('u1').jenis, 'tugas_rasmi');
  for (const type of ['masuk_sekolah', 'keluar_sekolah']) {
    await assert.rejects(() => punch._execute(type), /cuti_sakit/);
  }
});

test('a school holiday continues to block punch in despite official duty', async () => {
  const { punch, buttons } = setup([active('kursus')], { holiday: true });
  const blocker = punch.getBlocker({ id: 'u1', school_id: 'school-1' });
  assert.equal(blocker.kind, 'holiday');
  punch.applyPunchButtons({ hasMasuk: false, hasKeluar: false, holiday: blocker });
  assert.equal(buttons.masuk.disabled, true);
  await assert.rejects(() => punch._execute('masuk_sekolah'), /Hari ini cuti/);
});
