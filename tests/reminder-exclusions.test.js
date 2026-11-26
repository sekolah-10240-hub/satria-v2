const test = require('node:test');
const assert = require('node:assert/strict');
const { isActiveLeaveRecord, getActiveLeaveUserIds, isReminderWorkingDay } =
  require('../api/_lib/reminder-exclusions');

test('active leave and official duty block reminder punch notification', () => {
  const records = [
    { user_id: 'u1', jenis: 'cuti_sakit', status: 'pemakluman', tarikh_mula: '2026-11-09', tarikh_tamat: '2026-11-09' },
    { user_id: 'u2', jenis: 'tugas_rasmi', status: 'pemakluman', tarikh_mula: '2026-11-09', tarikh_tamat: '2026-11-11' },
    { user_id: 'u3', jenis: 'kursus', status: 'ditolak', tarikh_mula: '2026-11-09', tarikh_tamat: '2026-11-09' },
  ];

  const excluded = getActiveLeaveUserIds(records, '2026-11-09');
  assert.equal(excluded.has('u1'), true);
  assert.equal(excluded.has('u2'), true);
  assert.equal(excluded.has('u3'), false);
});

test('leave outside current date does not block reminder', () => {
  assert.equal(isActiveLeaveRecord({
    user_id: 'u1',
    status: 'pemakluman',
    tarikh_mula: '2026-11-10',
    tarikh_tamat: '2026-11-12',
  }, '2026-11-09'), false);
});

test('public holiday blocks reminder for every school', () => {
  const entries = [{ calendar_date: '2026-11-09', school_id: null, is_working_day: false }];
  assert.equal(isReminderWorkingDay({ school_id: 'school-a' }, entries, '2026-11-09', true), false);
  assert.equal(isReminderWorkingDay({ school_id: 'school-b' }, entries, '2026-11-09', true), false);
});

test('own school holiday applies only to that school and can override national entry', () => {
  const entries = [
    { calendar_date: '2026-11-09', school_id: null, is_working_day: false },
    { calendar_date: '2026-11-09', school_id: 'school-a', is_working_day: false },
    { calendar_date: '2026-11-09', school_id: 'school-b', is_working_day: true },
  ];
  assert.equal(isReminderWorkingDay({ school_id: 'school-a' }, entries, '2026-11-09', true), false);
  assert.equal(isReminderWorkingDay({ school_id: 'school-b' }, entries, '2026-11-09', true), true);
});

test('ordinary day uses weekly schedule when no calendar override exists', () => {
  assert.equal(isReminderWorkingDay({ school_id: 'school-a' }, [], '2026-11-09', true), true);
  assert.equal(isReminderWorkingDay({ school_id: 'school-a' }, [], '2026-11-09', false), false);
});
