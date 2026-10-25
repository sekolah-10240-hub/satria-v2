export type ImportRow = { line: number; start: string; end: string; holiday_type: string; description: string; is_working_day: boolean };
export type ImportResult = { rows: ImportRow[]; errors: string[] };

export const ACTIVITY_TYPE = 'Hari Aktiviti (Sabtu/Ahad bekerja)';

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

/**
 * Format: tarikh_mula,tarikh_akhir,jenis_cuti,catatan (satu baris satu cuti).
 * Baris kosong dan baris bermula dengan # diabaikan. Catatan boleh mengandungi koma.
 */
export function parseHolidayImport(text: string, allowedTypes: string[]): ImportResult {
  const lookup = new Map(allowedTypes.map((type) => [type.toLowerCase(), type]));
  lookup.set('hari aktiviti', ACTIVITY_TYPE);
  const rows: ImportRow[] = [];
  const errors: string[] = [];

  text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    if (/^tarikh_mula\s*,/i.test(trimmed)) return;
    const parts = trimmed.split(',');
    const [start, end, type] = parts.slice(0, 3).map((part) => part.trim());
    const note = parts.slice(3).join(',').trim();
    const endDate = end || start;
    if (!validDate(start) || !validDate(endDate)) { errors.push(`Baris ${line}: tarikh mesti dalam format TTTT-BB-HH (cth. 2026-08-31).`); return; }
    if (endDate < start) { errors.push(`Baris ${line}: tarikh akhir lebih awal daripada tarikh mula.`); return; }
    const matched = lookup.get((type || '').toLowerCase());
    if (!matched) { errors.push(`Baris ${line}: jenis cuti "${type || ''}" tidak dikenali.`); return; }
    rows.push({ line, start, end: endDate, holiday_type: matched, description: note, is_working_day: matched === ACTIVITY_TYPE });
  });

  if (!rows.length && !errors.length) errors.push('Tiada data cuti dijumpai dalam fail.');
  return { rows, errors };
}
