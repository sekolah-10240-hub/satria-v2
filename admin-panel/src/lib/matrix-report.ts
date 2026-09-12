import { format, getDaysInMonth, eachDayOfInterval, startOfMonth, endOfMonth, getDay } from 'date-fns';
import { ms } from 'date-fns/locale';
import type { Attendance, User, LeaveRecord } from '@/types';

export interface MatrixCell {
  in: {
    time: string;
    status: string;
    location: string | null;
    distance: number | null;
    device: string | null;
    note: string | null;
  } | null;
  out: {
    time: string;
    status: string;
    location: string | null;
    distance: number | null;
    device: string | null;
    note: string | null;
  } | null;
  leave: {
    type: string;
    reason: string | null;
  } | null;
}

export interface MatrixRow {
  bil: number;
  nama: string;
  jawatan: string | null;
  kategori: string;
  no_kp: string;
  days: MatrixCell[];
  statistics: {
    hadir: number;
    lewat: number;
    tidak_hadir: number;
    cuti: number;
    tugas_luar: number;
  };
}

export interface MatrixData {
  month: string;
  year: string;
  daysInMonth: number;
  dayNames: string[];
  rows: MatrixRow[];
  summary: {
    total_guru: number;
    total_akp: number;
    total_hadir: number;
    total_lewat: number;
    total_tidak_hadir: number;
    total_cuti: number;
    total_tugas_luar: number;
  };
}

const DAY_NAMES_MS = ['Aha', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'];

export function getDaysInMonthMatrix(year: number, month: number): number {
  return getDaysInMonth(new Date(year, month - 1));
}

export function getDayNameForDate(year: number, month: number, day: number): string {
  const date = new Date(year, month - 1, day);
  const dayIndex = getDay(date);
  return DAY_NAMES_MS[dayIndex];
}

export function getDayNamesForMonth(year: number, month: number): string[] {
  const daysInMonth = getDaysInMonth(new Date(year, month - 1));
  const dayNames: string[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    dayNames.push(getDayNameForDate(year, month, day));
  }
  return dayNames;
}

export function buildMatrixData(
  users: User[],
  attendance: Attendance[],
  leaves: LeaveRecord[],
  year: number,
  month: number
): MatrixData {
  const daysInMonth = getDaysInMonth(new Date(year, month - 1));
  const dayNames = getDayNamesForMonth(year, month);
  
  // Filter attendance for the selected month
  const monthAttendance = attendance.filter(a => {
    const attendanceDate = new Date(a.tarikh);
    return attendanceDate.getFullYear() === year && attendanceDate.getMonth() === month - 1;
  });

  // Filter leaves for the selected month
  const monthLeaves = leaves.filter(l => {
    const startDate = new Date(l.tarikh_mula);
    const endDate = new Date(l.tarikh_tamat);
    const monthStart = new Date(year, month - 1, 1);
    const monthEnd = new Date(year, month, 0);
    return startDate <= monthEnd && endDate >= monthStart;
  });

  // Build attendance map for quick lookup
  const attendanceMap = new Map<string, Attendance[]>();
  monthAttendance.forEach(a => {
    const key = `${a.user_id}-${a.tarikh}`;
    if (!attendanceMap.has(key)) {
      attendanceMap.set(key, []);
    }
    attendanceMap.get(key)!.push(a);
  });

  // Build leave map for quick lookup
  const leaveMap = new Map<string, LeaveRecord>();
  monthLeaves.forEach(l => {
    const startDate = new Date(l.tarikh_mula);
    const endDate = new Date(l.tarikh_tamat);
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      const dateStr = currentDate.toISOString().split('T')[0];
      leaveMap.set(`${l.user_id}-${dateStr}`, l);
      currentDate.setDate(currentDate.getDate() + 1);
    }
  });

  // Filter out Admin SATRIA users
  const filteredUsers = users.filter(user => 
    !user.nama.toLowerCase().includes('admin satria') && 
    !user.nama.toLowerCase().includes('admin')
  );

  // Sort users by name A-Z
  const sortedUsers = [...filteredUsers].sort((a, b) => a.nama.localeCompare(b.nama));

  const rows: MatrixRow[] = sortedUsers.map((user, index) => {
    const days: MatrixCell[] = [];
    
    let hadir = 0;
    let lewat = 0;
    let tidak_hadir = 0;
    let cuti = 0;
    let tugas_luar = 0;

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const key = `${user.id}-${dateStr}`;
      
      const dayAttendance = attendanceMap.get(key) || [];
      const dayLeave = leaveMap.get(key);

      let cell: MatrixCell = { in: null, out: null, leave: null };

      if (dayLeave) {
        cell.leave = {
          type: dayLeave.jenis,
          reason: dayLeave.sebab,
        };
        
        if (dayLeave.jenis.includes('cuti')) {
          cuti++;
        } else {
          tugas_luar++;
        }
      } else {
        const inPunch = dayAttendance.find(a => a.punch_type === 'masuk_sekolah');
        const outPunch = dayAttendance.find(a => a.punch_type === 'keluar_sekolah');

        if (inPunch) {
          cell.in = {
            time: inPunch.masa.slice(0, 5),
            status: inPunch.status,
            location: inPunch.lokasi,
            distance: inPunch.distance,
            device: inPunch.device_id,
            note: null,
          };

          if (inPunch.status === 'hadir') {
            hadir++;
          } else if (inPunch.status === 'lewat') {
            lewat++;
          }
        }

        if (outPunch) {
          cell.out = {
            time: outPunch.masa.slice(0, 5),
            status: outPunch.status,
            location: outPunch.lokasi,
            distance: outPunch.distance,
            device: outPunch.device_id,
            note: null,
          };
        }

        if (!inPunch && !outPunch) {
          tidak_hadir++;
        }
      }

      days.push(cell);
    }

    return {
      bil: index + 1,
      nama: user.nama,
      jawatan: user.jawatan,
      kategori: user.kategori,
      no_kp: user.no_kp,
      days,
      statistics: {
        hadir,
        lewat,
        tidak_hadir,
        cuti,
        tugas_luar,
      },
    };
  });

  // Calculate summary
  const summary = {
    total_guru: sortedUsers.filter(u => u.kategori === 'guru').length,
    total_akp: sortedUsers.filter(u => u.kategori === 'akp').length,
    total_hadir: rows.reduce((sum, r) => sum + r.statistics.hadir, 0),
    total_lewat: rows.reduce((sum, r) => sum + r.statistics.lewat, 0),
    total_tidak_hadir: rows.reduce((sum, r) => sum + r.statistics.tidak_hadir, 0),
    total_cuti: rows.reduce((sum, r) => sum + r.statistics.cuti, 0),
    total_tugas_luar: rows.reduce((sum, r) => sum + r.statistics.tugas_luar, 0),
  };

  return {
    month: String(month).padStart(2, '0'),
    year: String(year),
    daysInMonth,
    dayNames,
    rows,
    summary,
  };
}

export function matrixToPdfData(matrixData: MatrixData): {
  headers: string[][];
  rows: string[][];
} {
  const headers: string[][] = [];
  const rows: string[][] = [];

  // Build header rows
  const headerRow1 = ['Bil', 'Nama', 'Jawatan'];
  const headerRow2 = ['', '', ''];
  
  for (let day = 1; day <= matrixData.daysInMonth; day++) {
    headerRow1.push(String(day));
    headerRow1.push('');
    headerRow2.push('IN');
    headerRow2.push('OUT');
  }
  
  headerRow1.push('Jumlah Hadir', 'Lewat', 'Tidak Hadir');
  headerRow2.push('', '', '');

  headers.push(headerRow1, headerRow2);

  // Build data rows
  matrixData.rows.forEach(row => {
    const dataRow: string[] = [
      String(row.bil),
      row.nama,
      row.jawatan || '-',
    ];

    row.days.forEach((day, dayIndex) => {
      if (day.leave) {
        if (day.leave.type.includes('cuti')) {
          dataRow.push('CUTI', '');
        } else {
          dataRow.push('TUGAS', '');
        }
      } else {
        dataRow.push(day.in?.time || '--', day.out?.time || '--');
      }
    });

    dataRow.push(
      String(row.statistics.hadir),
      String(row.statistics.lewat),
      String(row.statistics.tidak_hadir)
    );

    rows.push(dataRow);
  });

  return { headers, rows };
}

export function matrixToExcelData(matrixData: MatrixData): any[] {
  const data: any[] = [];

  // Build header row with professional formatting
  const headerRow: any = {
    Bil: 'Bil',
    Nama: 'Nama',
    Jawatan: 'Jawatan',
  };

  for (let day = 1; day <= matrixData.daysInMonth; day++) {
    headerRow[`${day} IN`] = `${day} IN`;
    headerRow[`${day} OUT`] = `${day} OUT`;
  }

  headerRow['Jumlah Hadir'] = 'Jumlah Hadir';
  headerRow['Lewat'] = 'Lewat';
  headerRow['Tidak Hadir'] = 'Tidak Hadir';
  headerRow['Cuti'] = 'Cuti';
  headerRow['Tugas Luar'] = 'Tugas Luar';
  headerRow['Jumlah Hari Bekerja'] = 'Jumlah Hari Bekerja';
  headerRow['Peratus Kehadiran'] = 'Peratus Kehadiran';

  data.push(headerRow);

  // Build day names row (second header row)
  const dayNamesRow: any = {
    Bil: '',
    Nama: '',
    Jawatan: '',
  };

  for (let day = 1; day <= matrixData.daysInMonth; day++) {
    dayNamesRow[`${day} IN`] = matrixData.dayNames[day - 1];
    dayNamesRow[`${day} OUT`] = '';
  }

  dayNamesRow['Jumlah Hadir'] = '';
  dayNamesRow['Lewat'] = '';
  dayNamesRow['Tidak Hadir'] = '';
  dayNamesRow['Cuti'] = '';
  dayNamesRow['Tugas Luar'] = '';
  dayNamesRow['Jumlah Hari Bekerja'] = '';
  dayNamesRow['Peratus Kehadiran'] = '';

  data.push(dayNamesRow);

  // Build data rows
  matrixData.rows.forEach(row => {
    const dataRow: any = {
      Bil: row.bil,
      Nama: row.nama,
      Jawatan: row.jawatan || '-',
    };

    row.days.forEach((day, dayIndex) => {
      if (day.leave) {
        if (day.leave.type.includes('cuti')) {
          dataRow[`${dayIndex + 1} IN`] = 'CUTI';
        } else {
          dataRow[`${dayIndex + 1} IN`] = 'TUGAS';
        }
        dataRow[`${dayIndex + 1} OUT`] = day.leave.type;
      } else {
        dataRow[`${dayIndex + 1} IN`] = day.in?.time || '-';
        dataRow[`${dayIndex + 1} OUT`] = day.out?.time || '-';
      }
    });

    dataRow['Jumlah Hadir'] = row.statistics.hadir;
    dataRow['Lewat'] = row.statistics.lewat;
    dataRow['Tidak Hadir'] = row.statistics.tidak_hadir;
    dataRow['Cuti'] = row.statistics.cuti;
    dataRow['Tugas Luar'] = row.statistics.tugas_luar;
    
    // Calculate working days (excluding weekends)
    const workingDays = row.days.filter((day, index) => {
      const dayName = matrixData.dayNames[index];
      return dayName !== 'Sabtu' && dayName !== 'Ahad';
    }).length;
    
    dataRow['Jumlah Hari Bekerja'] = workingDays;
    
    // Calculate attendance percentage
    const totalPresent = row.statistics.hadir + row.statistics.lewat;
    const percentage = workingDays > 0 ? ((totalPresent / workingDays) * 100).toFixed(1) : '0.0';
    dataRow['Peratus Kehadiran'] = `${percentage}%`;

    data.push(dataRow);
  });

  // Add summary row at the bottom
  const summaryRow: any = {
    Bil: '',
    Nama: 'JUMLAH',
    Jawatan: '',
  };

  for (let day = 1; day <= matrixData.daysInMonth; day++) {
    summaryRow[`${day} IN`] = '';
    summaryRow[`${day} OUT`] = '';
  }

  summaryRow['Jumlah Hadir'] = matrixData.summary.total_hadir;
  summaryRow['Lewat'] = matrixData.summary.total_lewat;
  summaryRow['Tidak Hadir'] = matrixData.summary.total_tidak_hadir;
  summaryRow['Cuti'] = matrixData.summary.total_cuti;
  summaryRow['Tugas Luar'] = matrixData.summary.total_tugas_luar;
  summaryRow['Jumlah Hari Bekerja'] = '';
  summaryRow['Peratus Kehadiran'] = '';

  data.push(summaryRow);

  return data;
}
