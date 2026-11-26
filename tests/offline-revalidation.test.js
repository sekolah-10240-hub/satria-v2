const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '../js/offline-punch.js'), 'utf8');
const geofencing = fs.readFileSync(path.join(__dirname, '../js/geofencing.js'), 'utf8');

function load(locations) {
  const context = {
    window: {}, console,
    satriaDB: { getActiveLocationsForOfflinePunch: async () => ({ data: locations, error: null }) },
    SATRIA_CONFIG: { geofencing: {} },
  };
  vm.runInNewContext(`${geofencing}\n${code}`, context);
  context.SatriaGeofencing = context.window.SatriaGeofencing || context.SatriaGeofencing;
  return context.window.SatriaOfflinePunch;
}

const school = { id: 'loc1', latitude: 2.412, longitude: 111.396, radius_meter: 84 };

test('offline record inside the radius keeps its status', async () => {
  const offline = load([school]);
  const out = await offline.revalidateRecord({ location_id: 'loc1', latitude: 2.4121, longitude: 111.3961, status: 'hadir', distance: 0, punch_type: 'masuk_sekolah' });
  assert.equal(out.status, 'hadir');
  assert.equal(out.approval_type, 'offline');
});

test('offline record outside the radius is forced to luar_radius', async () => {
  const offline = load([school]);
  const out = await offline.revalidateRecord({ location_id: 'loc1', latitude: 2.5, longitude: 111.5, status: 'hadir', distance: 0, punch_type: 'keluar_sekolah' });
  assert.equal(out.status, 'luar_radius');
  assert.equal(out.approval_type, 'offline_luar_kawasan');
  assert.ok(out.distance > 84);
});

test('unknown location leaves the record unchanged', async () => {
  const offline = load([school]);
  const record = { location_id: 'x', latitude: 2.5, longitude: 111.5, status: 'hadir' };
  assert.deepEqual(await offline.revalidateRecord(record), record);
});
