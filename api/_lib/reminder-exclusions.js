function isActiveLeaveRecord(record, date) {
  if (!record || record.status === 'ditolak') return false;
  return Boolean(record.tarikh_mula && record.tarikh_tamat)
    && record.tarikh_mula <= date
    && record.tarikh_tamat >= date;
}

function getActiveLeaveUserIds(records, date) {
  const ids = new Set();
  for (const record of records || []) {
    if (isActiveLeaveRecord(record, date)) ids.add(record.user_id);
  }
  return ids;
}

function isReminderWorkingDay(user, entries, date, weeklyEnabled) {
  const schoolEntries = (entries || []).filter((entry) =>
    entry.calendar_date === date && entry.school_id && entry.school_id === user.school_id
  );
  if (schoolEntries.length) return Boolean(schoolEntries[0].is_working_day);

  const nationalEntries = (entries || []).filter((entry) =>
    entry.calendar_date === date && !entry.school_id
  );
  if (nationalEntries.length) return Boolean(nationalEntries[0].is_working_day);

  return Boolean(weeklyEnabled);
}

module.exports = { isActiveLeaveRecord, getActiveLeaveUserIds, isReminderWorkingDay };
