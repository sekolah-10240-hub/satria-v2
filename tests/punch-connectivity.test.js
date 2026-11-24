const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '../js/punch.js'), 'utf8');

function loadPunch({
  online = true,
  contextError = null,
  cacheError = null,
  createError = null,
  credentialError = null,
  credentialPending = false,
} = {}) {
  const pending = [];
  const attendanceWrites = [];
  let contextReads = 0;
  const user = { id: 'user-1', school_id: 'school-1', kategori: 'guru' };
  const settings = { biometric_required: false, guru_start_time: '07:00:00' };
  const userDetails = { kategori: 'guru', biometric_exemption: false };
  const location = { id: 'location-1', nama_lokasi: 'Sekolah', latitude: 2, longitude: 102, radius_meter: 100 };
  const cachedContext = {
    settings,
    deviceOk: true,
    deviceId: 'device-1',
    userDetails,
    locations: [location],
  };
  const context = {
    window: {},
    navigator: { onLine: online },
    console,
    setTimeout,
    clearTimeout,
    SatriaAuth: { getUser: () => user },
    SatriaUtils: {
      generateDeviceId: () => 'device-1',
      showLoading() {},
      updateLoading() {},
      hideLoading() {},
      getToday: () => '2026-11-24',
      gpsDebugLog() {},
      haptic() {},
      showToast() {},
      punchTypeLabel: () => 'Punch',
    },
    SatriaWebAuthn: {
      prefetchCredentials: () => {
        if (credentialPending) return new Promise(() => {});
        if (credentialError) return Promise.reject(new Error(credentialError));
        return Promise.resolve([]);
      },
      isPlatformAuthenticatorAvailable: async () => false,
      getCachedCredentials: () => [],
    },
    satriaDB: {
      getSettingsForOfflinePunch: async () => ({
        data: contextError ? null : settings,
        error: contextError ? new Error(contextError) : null,
      }),
      checkDeviceForOfflinePunch: async () => ({ registered: true, error: null }),
      getUserByIdForOfflinePunch: async () => ({ data: userDetails, error: null }),
      getActiveLocationsForOfflinePunch: async () => ({ data: [location], error: null }),
      createAttendance: async (record) => {
        attendanceWrites.push(record);
        return createError
          ? { data: null, error: new Error(createError) }
          : { data: { id: 'attendance-1', ...record }, error: null };
      },
      logAudit() {},
      createNotification() {},
    },
    SatriaOfflinePunch: {
      cachePunchContext: async () => {
        if (cacheError) throw new Error(cacheError);
      },
      getPunchContext: async () => {
        contextReads++;
        return cachedContext;
      },
      savePending: async ({ record }) => pending.push(record),
    },
    SatriaGeofencing: {
      getCurrentPosition: async () => ({ latitude: 2, longitude: 102, accuracy: 5 }),
      getLocationForPunchType: () => [location],
      isWithinRadius: () => ({ within: true, distance: 0 }),
    },
  };

  vm.runInNewContext(code, context);
  const punch = context.window.SatriaPunch;
  punch.getBlocker = () => null;
  punch.isEarlyExit = () => false;
  punch.getCachedTodayRecords = async () => [];
  punch.cacheTodayRecords = async () => {};
  return { punch, pending, attendanceWrites, getContextReads: () => contextReads };
}

test('online context errors do not fall back to cached offline punches', async () => {
  const state = loadPunch({ online: true, contextError: 'server timeout' });

  await assert.rejects(state.punch.execute('masuk_sekolah'), /Semakan online gagal/);
  assert.equal(state.getContextReads(), 0);
  assert.equal(state.pending.length, 0);
  assert.equal(state.attendanceWrites.length, 0);
});

test('online punch is saved normally when offline cache storage fails', async () => {
  const state = loadPunch({ online: true, cacheError: 'IndexedDB unavailable' });

  await state.punch.execute('masuk_sekolah');
  assert.equal(state.attendanceWrites.length, 1);
  assert.equal(Object.hasOwn(state.attendanceWrites[0], 'is_offline'), false);
  assert.equal(state.pending.length, 0);
});

test('online punch does not depend on biometric credential prefetch when biometrics are not required', async () => {
  const state = loadPunch({ online: true, credentialPending: true });

  await state.punch.execute('masuk_sekolah');
  assert.equal(state.attendanceWrites.length, 1);
  assert.equal(state.pending.length, 0);
});

test('online punch continues when optional biometric credential lookup fails', async () => {
  const state = loadPunch({ online: true, credentialError: 'Failed to fetch' });

  await state.punch.execute('masuk_sekolah');
  assert.equal(state.attendanceWrites.length, 1);
  assert.equal(state.pending.length, 0);
});

test('online save transport errors are not mislabeled or queued as offline punches', async () => {
  const state = loadPunch({ online: true, createError: 'Failed to fetch' });

  await assert.rejects(state.punch.execute('masuk_sekolah'), /Status punch tidak dapat dipastikan/);
  assert.equal(state.attendanceWrites.length, 1);
  assert.equal(state.pending.length, 0);
});

test('genuinely offline punches continue using the local pending queue', async () => {
  const state = loadPunch({ online: false });

  const result = await state.punch.execute('masuk_sekolah');
  assert.equal(result.offline, true);
  assert.equal(result.pending, true);
  assert.equal(state.getContextReads(), 1);
  assert.equal(state.attendanceWrites.length, 0);
  assert.equal(state.pending.length, 1);
});
