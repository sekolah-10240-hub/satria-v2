const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '../js/punch.js'), 'utf8');
const context = { window: {}, console };
vm.runInNewContext(code, context);
const punch = context.window.SatriaPunch;

const settings = {
  guru_masa_keluar: '13:45:00',
  guru_masa_keluar_jumaat: '12:30:00',
  akp_masa_keluar: '17:00:00',
  akp_masa_keluar_jumaat: null,
};
const friday = new Date(2026, 9, 23);
const thursday = new Date(2026, 9, 22);

test('Friday uses the special exit time when set', () => {
  assert.equal(punch.resolveExitTime(settings, 'guru', friday), '12:30');
});

test('other days use the normal exit time', () => {
  assert.equal(punch.resolveExitTime(settings, 'guru', thursday), '13:45');
});

test('Friday falls back to the normal exit time when not set', () => {
  assert.equal(punch.resolveExitTime(settings, 'akp', friday), '17:00');
});

test('missing settings return null', () => {
  assert.equal(punch.resolveExitTime(null, 'guru', friday), null);
});
