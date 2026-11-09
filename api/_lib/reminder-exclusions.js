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

module.exports = { isActiveLeaveRecord, getActiveLeaveUserIds };
