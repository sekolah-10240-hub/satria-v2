const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(file, extra = {}) {
  const code = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const store = {};
  const context = {
    window: {}, console, document: { querySelector: () => null, getElementById: () => null },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    ...extra,
  };
  context.window.localStorage = context.localStorage;
  vm.runInNewContext(`${code}\nthis.__m = ${file.includes('holiday') ? 'SatriaHoliday' : file.includes('leave') ? 'SatriaLeave' : 'SatriaPunch'};`, context);
  return { mod: context.__m, context, store };
}

const SCHOOL = 'school-1';
const { mod: holiday } = load('js/holiday.js');

const entries = [
  { calendar_date: '2026-08-31', is_working_day: false, holiday_type: 'Hari Kebangsaan', description: null, school_id: null },
  { calendar_date: '2026-09-01', is_working_day: false, holiday_type: 'Cuti Sekolah', description: 'Hari sukan', school_id: SCHOOL },
  { calendar_date: '2026-09-02', is_working_day: false, holiday_type: 'Cuti Sekolah Lain', description: null, school_id: 'school-2' },
  { calendar_date: '2026-09-05', is_working_day: true, holiday_type: null, description: 'Hari Sukan', school_id: SCHOOL },
  { calendar_date: '2026-09-07', is_working_day: true, holiday_type: null, description: 'Dibatalkan', school_id: SCHOOL },
  { calendar_date: '2026-09-07', is_working_day: false, holiday_type: 'Cuti Kementerian', description: null, school_id: null },
];

test('national holiday blocks punch in', () => {
  const day = holiday.resolveDay('2026-08-31', entries, SCHOOL);
  assert.equal(day.holiday, true);
  assert.equal(day.name, 'Hari Kebangsaan');
  assert.equal(day.kind, 'kebangsaan');
});

test('own school holiday applies, another school holiday does not', () => {
  assert.equal(holiday.resolveDay('2026-09-01', entries, SCHOOL).holiday, true);
  assert.equal(holiday.resolveDay('2026-09-01', entries, SCHOOL).kind, 'sekolah');
  assert.equal(holiday.resolveDay('2026-09-02', entries, SCHOOL).holiday, false);
});

test('Sunday is a weekend holiday, Saturday too unless an activity is set', () => {
  assert.equal(holiday.resolveDay('2026-09-06', entries, SCHOOL).holiday, true);
  assert.equal(holiday.resolveDay('2026-09-12', entries, SCHOOL).holiday, true);
  assert.equal(holiday.resolveDay('2026-09-05', entries, SCHOOL).holiday, false);
});

test('school entry overrides the national entry on the same date', () => {
  assert.equal(holiday.resolveDay('2026-09-07', entries, SCHOOL).holiday, false);
  assert.equal(holiday.resolveDay('2026-09-07', entries, 'school-2').holiday, true);
});

test('ordinary weekday is not a holiday', () => {
  assert.equal(holiday.resolveDay('2026-09-03', entries, SCHOOL).holiday, false);
});

test('cached calendar is used offline', async () => {
  const { mod, store } = load('js/holiday.js', { navigator: { onLine: false } });
  store['satria:holidays:school-1'] = JSON.stringify(entries);
  const data = await mod.load(SCHOOL);
  assert.equal(data.length, entries.length);
  assert.equal(mod.readCache('missing').length, 0);
});

const { mod: punch } = load('js/punch.js');
const settings = { guru_masa_keluar: '13:45:00', guru_masa_keluar_jumaat: '12:30:00' };

test('exit before the set time is early, at or after is not', () => {
  assert.equal(punch.isEarlyExit(settings, 'guru', new Date(2026, 9, 22, 13, 44)), true);
  assert.equal(punch.isEarlyExit(settings, 'guru', new Date(2026, 9, 22, 13, 45)), false);
  assert.equal(punch.isEarlyExit(settings, 'guru', new Date(2026, 9, 22, 15, 0)), false);
});

test('Friday early exit uses the Friday time', () => {
  assert.equal(punch.isEarlyExit(settings, 'guru', new Date(2026, 9, 23, 12, 40)), false);
  assert.equal(punch.isEarlyExit(settings, 'guru', new Date(2026, 9, 23, 12, 0)), true);
});

test('missing settings never mark an exit as early', () => {
  assert.equal(punch.isEarlyExit(null, 'guru', new Date(2026, 9, 22, 8, 0)), false);
});

test('1.30 pm is not early when punch out time is 1.20 pm', () => {
  assert.equal(
    punch.isEarlyExit({ guru_masa_keluar: '13:20:00' }, 'guru', new Date(2026, 10, 3, 13, 30)),
    false,
  );
});

test('punch in is rejected on a cached holiday before any network call', async () => {
  const holidayEnv = load('js/holiday.js');
  holidayEnv.store['satria:holidays:school-1'] = JSON.stringify(entries);
  const { mod, context } = load('js/punch.js');
  context.window.SatriaHoliday = Object.assign(Object.create(holidayEnv.mod), {
    getTodayFromCache: () => holidayEnv.mod.resolveDay('2026-08-31', entries, SCHOOL),
  });
  context.SatriaAuth = { getUser: () => ({ id: 'u1', school_id: SCHOOL }) };
  await assert.rejects(() => mod._execute('masuk_sekolah'), /Hari ini cuti: Hari Kebangsaan/);
});

test('holiday without punch shows "Hari Cuti" instead of "Belum Punch"', async () => {
  const env = load('js/punch.js', { navigator: { onLine: false } });
  env.context.SatriaUtils = { getToday: () => '2026-10-25', formatMasa: (m) => m };
  env.context.SatriaAuth = { getUser: () => ({ id: 'u1', school_id: SCHOOL }) };
  env.context.SatriaOfflinePunch = { getCache: async () => null, getPending: async () => [] };
  env.context.window.SatriaHoliday = { getTodayFromCache: () => ({ holiday: true, name: 'Cuti Hujung Minggu (Ahad)' }) };
  const state = await env.mod.getTodayStatus('u1', { cacheOnly: true });
  assert.equal(state.status, 'cuti');
  assert.equal(state.heroLabel, 'Hari Cuti');
});

test('active personal leave replaces "Belum Punch" and blocks both punches', async () => {
  const leaveEnv = load('js/leave.js');
  leaveEnv.store['satria:leave:u1'] = JSON.stringify([
    { jenis: 'cuti_sakit', tarikh_mula: '2026-10-24', tarikh_tamat: '2026-10-26' },
    { jenis: 'kursus', tarikh_mula: '2026-11-01', tarikh_tamat: '2026-11-02' },
  ]);
  assert.equal(leaveEnv.mod.getActiveFromCache('u1', '2026-10-25').jenis, 'cuti_sakit');
  assert.equal(leaveEnv.mod.getActiveFromCache('u1', '2026-10-27'), null);

  const env = load('js/punch.js', { navigator: { onLine: false } });
  env.context.SatriaUtils = { getToday: () => '2026-10-25', formatMasa: (m) => m, leaveTypeLabel: () => 'Cuti Sakit' };
  env.context.SatriaAuth = { getUser: () => ({ id: 'u1', school_id: SCHOOL }) };
  env.context.SatriaOfflinePunch = { getCache: async () => null, getPending: async () => [] };
  env.context.window.SatriaLeave = { getActiveFromCache: () => ({ jenis: 'cuti_sakit' }) };
  const state = await env.mod.getTodayStatus('u1', { cacheOnly: true });
  assert.equal(state.status, 'cuti');
  assert.equal(state.heroLabel, 'Cuti Sakit');
  await assert.rejects(() => env.mod._execute('masuk_sekolah'), /Cuti Sakit/);
  await assert.rejects(() => env.mod._execute('keluar_sekolah'), /Cuti Sakit/);
});
