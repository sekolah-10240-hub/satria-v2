const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '../js/geofencing.js'), 'utf8');

function runGeofencing(getCurrentPosition) {
  const context = {
    navigator: { geolocation: { getCurrentPosition } },
    window: {},
    SatriaAuth: { getUser: () => ({ id: 'test-user' }) },
    SatriaUtils: { gpsDebugLog() {} }
  };
  vm.runInNewContext(code, context);
  return context.window.SatriaGeofencing;
}

test('high accuracy timeout falls back to low accuracy GPS', async () => {
  let calls = 0;
  const geofencing = runGeofencing((success, failure, options) => {
    calls++;
    if (calls === 1) {
      assert.equal(options.enableHighAccuracy, true);
      failure({ code: 3, message: 'timeout' });
      return;
    }
    assert.equal(options.enableHighAccuracy, false);
    success({
      coords: { latitude: 2.4123898, longitude: 111.3959736, accuracy: 15 },
      timestamp: Date.now()
    });
  });

  const position = await geofencing.getCurrentPosition();
  assert.equal(position.latitude, 2.4123898);
  assert.equal(position.longitude, 111.3959736);
  assert.equal(calls, 2);
});

test('permission denial is not retried with a low accuracy fallback', async () => {
  let calls = 0;
  const geofencing = runGeofencing((success, failure, options) => {
    calls++;
    assert.equal(options.enableHighAccuracy, true);
    failure({ code: 1, message: 'denied' });
  });

  await assert.rejects(geofencing.getCurrentPosition(), /GPS ditolak/);
  assert.equal(calls, 1);
});
