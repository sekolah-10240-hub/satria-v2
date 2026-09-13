import { formatDate, KATEGORI_LABELS, LEAVE_LABELS, STATUS_LABELS } from './utils';
import type { Attendance, LeaveRecord, User } from '@/types';

export const PDF_REPORT_COLUMNS = [
  'Bil',
  'Tarikh',
  'Nama',
  'Kategori',
  'Jawatan',
  'Punch Masuk',
  'Punch Keluar',
  'Status',
  'Lokasi',
] as const;

export type PdfReportRow = Record<(typeof PDF_REPORT_COLUMNS)[number], string>;

const LEAVE_STATUS_SHORT: Record<string, string> = {
  cuti_rehat_khas: 'CRK',
  cuti_sakit: 'Cuti Sakit',
  cuti_tanpa_rekod: 'Cuti Tanpa Rekod',
  kursus: 'Kursus',
  mesyuarat: 'Mesyuarat',
  tugas_rasmi: 'Tugas Rasmi',
  aktiviti_luar: 'Aktiviti Luar',
  lain_lain_urusan: 'Lain-lain Urusan',
};

type RowEntry = { sortDate: string; sortName: string; row: PdfReportRow };

function formatTime(masa?: string | null) {
  if (!masa) return '-';
  return masa.slice(0, 5);
}

function attendanceStatusLabel(status: string) {
  return STATUS_LABELS[status] || status;
}

function leaveStatusLabel(jenis: string) {
  return LEAVE_STATUS_SHORT[jenis] || LEAVE_LABELS[jenis] || jenis;
}

function groupKey(userId: string, tarikh: string) {
  return `${userId}|${tarikh}`;
}

function expandDateRange(mula: string, tamat: string): string[] {
  const days: string[] = [];
  const cur = new Date(`${mula}T12:00:00`);
  const end = new Date(`${tamat}T12:00:00`);
  while (cur <= end) {
    const offset = cur.getTimezoneOffset() * 60000;  // Offset dalam ms
    const localDate = new Date(cur.getTime() - offset);
    days.push(localDate.toISOString().split('T')[0]);
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

function sortEntries(entries: RowEntry[]) {
  return entries.sort((a, b) => {
    const byDate = b.sortDate.localeCompare(a.sortDate);
    if (byDate !== 0) return byDate;
    return a.sortName.localeCompare(b.sortName);
  });
}

function formatPunchKeluar(masuk?: Attendance, keluar?: Attendance) {
  if (keluar?.masa) return formatTime(keluar.masa);
  if (masuk?.masa) return 'Tiada punch keluar';
  return '-';
}

function buildRowStatus(masuk?: Attendance, keluar?: Attendance) {
  const source = masuk || keluar;
  if (!source) return '-';
  const base = attendanceStatusLabel(source.status);
  if (masuk && !keluar) return `${base} · Tiada punch keluar`;
  return base;
}

function attendanceToRow(group: Attendance[]): RowEntry {
  const base = group[0];
  // Exclude admin users dari attendance records
  if (base.users?.role === 'admin') return null as any;
  
  const masuk = group.find((r) => r.punch_type === 'masuk_sekolah');
  const keluar = group.find((r) => r.punch_type === 'keluar_sekolah');
  const nama = base.users?.nama || '-';

  return {
    sortDate: base.tarikh,
    sortName: nama,
    row: {
      Bil: '', // Will be filled in after sorting
      Tarikh: formatDate(base.tarikh),
      Nama: nama,
      Kategori: KATEGORI_LABELS[base.users?.kategori || ''] || '-',
      Jawatan: base.users?.jawatan || '-',
      'Punch Masuk': formatTime(masuk?.masa),
      'Punch Keluar': formatPunchKeluar(masuk, keluar),
      Status: buildRowStatus(masuk, keluar),
      Lokasi: masuk?.lokasi || keluar?.lokasi || base.lokasi || '-',
    },
  };
}

function buildAttendanceEntries(records: Attendance[]): RowEntry[] {
  const groups = new Map<string, Attendance[]>();
  for (const r of records) {
    const key = groupKey(r.user_id, r.tarikh);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }
  return sortEntries([...groups.values()].map(attendanceToRow).filter(e => e !== null));
}

function monthEndDate(bulan: string) {
  const [y, m] = bulan.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${bulan}-${String(last).padStart(2, '0')}`;
}

export function buildPdfReportRows(
  records: Attendance[],
  leaves: LeaveRecord[],
  filters: { tarikh?: string; bulan?: string; kategori?: string },
  allUsers?: User[]
): PdfReportRow[] {
  const existingKeys = new Set<string>();
  const entries = buildAttendanceEntries(records);

  for (const r of records) existingKeys.add(groupKey(r.user_id, r.tarikh));

  const monthStart = filters.bulan ? `${filters.bulan}-01` : null;
  const monthEnd = filters.bulan ? monthEndDate(filters.bulan) : null;

  const inScope = (date: string) => {
    if (filters.tarikh) return date === filters.tarikh;
    if (monthStart && monthEnd) return date >= monthStart && date <= monthEnd;
    return true;
  };

  for (const leave of leaves) {
    if (leave.status !== 'pemakluman' && leave.status !== 'diluluskan' && leave.status !== 'menunggu') continue;
    const user = leave.users;
    if (!user) continue;
    if (filters.kategori && user.kategori !== filters.kategori) continue;
    if (user.role === 'admin') continue; // Exclude admin users dari leave records

    for (const day of expandDateRange(leave.tarikh_mula, leave.tarikh_tamat)) {
      if (!inScope(day)) continue;
      const key = groupKey(leave.user_id, day);
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);

      const nama = user.nama || '-';
      entries.push({
        sortDate: day,
        sortName: nama,
        row: {
          Bil: '', // Will be filled in after sorting
          Tarikh: formatDate(day),
          Nama: nama,
          Kategori: KATEGORI_LABELS[user.kategori || ''] || '-',
          Jawatan: user.jawatan || '-',
          'Punch Masuk': '-',
          'Punch Keluar': '-',
          Status: leaveStatusLabel(leave.jenis),
          Lokasi: '-',
        },
      });
    }
  }

  // Add users without attendance/leave records
  if (allUsers && allUsers.length > 0) {
    const datesToInclude: string[] = [];
    if (filters.tarikh) {
      datesToInclude.push(filters.tarikh);
    } else if (monthStart && monthEnd) {
      const cur = new Date(`${monthStart}T12:00:00`);
      const end = new Date(`${monthEnd}T12:00:00`);
      while (cur <= end) {
        const offset = cur.getTimezoneOffset() * 60000;
        const localDate = new Date(cur.getTime() - offset);
        datesToInclude.push(localDate.toISOString().split('T')[0]);
        cur.setDate(cur.getDate() + 1);
      }
    }

    for (const user of allUsers) {
      if (filters.kategori && user.kategori !== filters.kategori) continue;
      if (user.status !== 'aktif') continue;
      if (user.role === 'admin') continue; // Exclude admin users dari laporan

      for (const date of datesToInclude) {
        const key = groupKey(user.id, date);
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);

        const nama = user.nama || '-';
        entries.push({
          sortDate: date,
          sortName: nama,
          row: {
            Bil: '', // Will be filled in after sorting
            Tarikh: formatDate(date),
            Nama: nama,
            Kategori: KATEGORI_LABELS[user.kategori || ''] || '-',
            Jawatan: user.jawatan || '-',
            'Punch Masuk': 'Tiada punch masuk',
            'Punch Keluar': '-',
            Status: '-',
            Lokasi: '-',
          },
        });
      }
    }
  }

  const sorted = sortEntries(entries);
  // Add sequential numbering
  sorted.forEach((e, index) => {
    e.row.Bil = String(index + 1);
  });
  
  return sorted.map((e) => e.row);
}

export function pdfRowsToTable(rows: PdfReportRow[]) {
  return {
    columns: [...PDF_REPORT_COLUMNS],
    data: rows.map((r) => PDF_REPORT_COLUMNS.map((col) => r[col])),
  };
}
