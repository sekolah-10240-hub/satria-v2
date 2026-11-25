import { supabase } from './supabase';
import { adminRequest } from './account-requests-api';
import { getToday, getMonthEndDate } from './utils';
import { ADMIN_API_BASE, getAdminContextHeaders, getAdminUser } from './auth';
import type { DashboardStats, User, Attendance, AuditLog, EmergencyRequest } from '@/types';

export async function getDashboardStats(): Promise<DashboardStats> {
  const today = getToday();

  const [usersResult, guruResult, akpResult, attendanceResult, emergenciesResult] = await Promise.all([
    supabase.from('users').select('id', { count: 'exact', head: true }).eq('status', 'aktif').neq('role', 'admin'),
    supabase.from('users').select('id', { count: 'exact', head: true }).eq('status', 'aktif').eq('kategori', 'guru'),
    supabase.from('users').select('id', { count: 'exact', head: true }).eq('status', 'aktif').eq('kategori', 'akp'),
    supabase.from('attendance').select('user_id, status').eq('tarikh', today).eq('punch_type', 'masuk_sekolah'),
    supabase.from('emergency_requests').select('*', { count: 'exact', head: true }).eq('status', 'menunggu_pengesahan'),
  ]);
  const totalUsers = usersResult.count;
  const totalGuru = guruResult.count;
  const totalAkp = akpResult.count;
  const todayAttendance = attendanceResult.data;

  const hadir = todayAttendance?.filter(a => a.status === 'hadir').length || 0;
  const lewat = todayAttendance?.filter(a => a.status === 'lewat').length || 0;
  const luarRadius = todayAttendance?.filter(a => a.status === 'luar_radius').length || 0;
  const punchedUsers = new Set(todayAttendance?.map(a => a.user_id));
  const belumHadir = (totalGuru || 0) + (totalAkp || 0) - punchedUsers.size;

  return {
    totalUsers: totalUsers || 0,
    totalGuru: totalGuru || 0,
    totalAkp: totalAkp || 0,
    hadirHariIni: hadir,
    belumHadir: Math.max(0, belumHadir),
    lewat,
    luarRadius,
    permohonanKecemasan: emergenciesResult.count || 0,
  };
}

function timeToMinutes(value?: string | null) {
  if (!value) return null;
  const [hours, minutes] = value.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

export function recalculatePunchOutStatuses(records: Attendance[], settings: Record<string, unknown> | null): Attendance[] {
  if (!settings) return records;
  return records.map((record) => {
    if (record.punch_type !== 'keluar_sekolah' || !record.masa || !record.tarikh) return record;
    if (!['hadir', 'awal'].includes(record.status)) return record;

    const date = new Date(`${record.tarikh}T12:00:00`);
    const kategori = record.users?.kategori === 'akp' ? 'akp' : 'guru';
    const prefix = kategori === 'akp' ? 'akp' : 'guru';
    const fridayTime = settings[`${prefix}_masa_keluar_jumaat`];
    const normalTime = settings[`${prefix}_masa_keluar`];
    const fallbackTime = prefix === 'akp' ? '17:00:00' : '13:45:00';
    const exitValue = date.getDay() === 5 && fridayTime ? fridayTime : normalTime || fallbackTime;
    const exitMinutes = timeToMinutes(String(exitValue));
    const punchMinutes = timeToMinutes(record.masa);
    if (exitMinutes === null || punchMinutes === null) return record;

    const recalculatedStatus: Attendance['status'] = punchMinutes < exitMinutes ? 'awal' : 'hadir';
    return recalculatedStatus === record.status ? record : { ...record, status: recalculatedStatus };
  });
}

export async function getTodayAttendance() {
  const [{ data, error }, { data: settings }] = await Promise.all([
    supabase
      .from('attendance')
      .select('*, users!attendance_user_id_fkey(nama, no_kp, jawatan, kategori, bahagian)')
      .eq('tarikh', getToday())
      .order('masa', { ascending: false }),
    supabase.from('settings').select('*').limit(1).single(),
  ]);
  if (error) throw new Error(error.message);
  return recalculatePunchOutStatuses((data || []) as Attendance[], settings);
}

export async function getPendingAttendanceApprovals(): Promise<Attendance[]> {
  const result = await adminRequest<{ data: Attendance[] }>('/api/admin/users?action=attendance-approval');
  return result.data || [];
}

export async function approveAttendanceRecord(attendanceId: string): Promise<void> {
  await adminRequest('/api/admin/users?action=attendance-approval', { attendance_id: attendanceId });
}

export interface AttendanceNetworkOutage {
  id: string;
  school_id: string;
  outage_date: string;
  handling_mode: 'auto_approve' | 'bulk_approve';
  declared_by: string;
  created_at: string;
  pending_count?: number;
}

export async function getAttendanceNetworkOutages(): Promise<AttendanceNetworkOutage[]> {
  const result = await adminRequest<{ data: AttendanceNetworkOutage[] }>(
    '/api/admin/users?action=attendance-network-outage',
  );
  return result.data || [];
}

export async function declareAttendanceNetworkOutage(
  outageDate: string,
  handlingMode: AttendanceNetworkOutage['handling_mode'],
) {
  return adminRequest<{ data: AttendanceNetworkOutage; approved_count: number; pending_count?: number }>(
    '/api/admin/users?action=attendance-network-outage',
    { operation: 'declare', outage_date: outageDate, handling_mode: handlingMode },
  );
}

export async function bulkApproveOfflineAttendance(outageDate: string) {
  return adminRequest<{ approved_count: number }>(
    '/api/admin/users?action=attendance-network-outage',
    { operation: 'bulk-approve', outage_date: outageDate, handling_mode: 'bulk_approve' },
  );
}

export async function getRecentActivity(limit = 10) {
  const { data } = await supabase
    .from('audit_logs')
    .select('*, users(nama)')
    .order('created_at', { ascending: false })
    .limit(limit);
  return (data || []) as AuditLog[];
}

export async function getPendingEmergencies() {
  const { data } = await supabase
    .from('emergency_requests')
    .select('*, users(nama, no_kp, jawatan)')
    .eq('status', 'menunggu_pengesahan')
    .order('created_at', { ascending: false });
  return (data || []) as EmergencyRequest[];
}

export async function getMonthlyAttendance() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const { data } = await supabase.from('attendance').select('tarikh, status')
    .gte('tarikh', `${monthKey}-01`).lte('tarikh', `${monthKey}-${String(daysInMonth).padStart(2, '0')}`)
    .eq('punch_type', 'masuk_sekolah');
  const byDay = new Map<string, { hadir: number; lewat: number }>();
  for (const row of data || []) {
    const day = String(Number(row.tarikh.slice(8, 10)));
    const counts = byDay.get(day) || { hadir: 0, lewat: 0 };
    if (row.status === 'hadir') counts.hadir++;
    if (row.status === 'lewat') counts.lewat++;
    byDay.set(day, counts);
  }
  return Array.from({ length: daysInMonth }, (_, index) => {
    const day = String(index + 1);
    const counts = byDay.get(day);
    return { day, hadir: counts?.hadir || 0, lewat: counts?.lewat || 0, tidak: 0 };
  });
}

export async function getAttendanceTrend() {
  const months = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
  const year = new Date().getFullYear();
  const byMonth = Array.from({ length: 12 }, () => ({ guru: 0, akp: 0 }));
  const { data } = await supabase.from('attendance').select('tarikh, users!attendance_user_id_fkey!inner(kategori)')
    .gte('tarikh', `${year}-01-01`).lte('tarikh', `${year}-12-31`)
    .eq('punch_type', 'masuk_sekolah');
  for (const row of data || []) {
    const monthIndex = Number(row.tarikh.slice(5, 7)) - 1;
    const category = (row.users as { kategori?: string } | null)?.kategori;
    if (monthIndex < 0 || monthIndex > 11) continue;
    if (category === 'guru') byMonth[monthIndex].guru++;
    if (category === 'akp') byMonth[monthIndex].akp++;
  }
  return byMonth.map((counts, index) => ({ bulan: months[index], ...counts }));
}

export async function getAllUsers(kategori?: string, opts?: { includeArchived?: boolean }) {
  let query = supabase.from('users').select('*').order('nama');
  if (kategori) query = query.eq('kategori', kategori);
  if (!opts?.includeArchived) query = query.neq('status', 'arkib');
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []) as User[];
}

export async function getArchivedUsers() {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('status', 'arkib')
    .order('arkib_pada', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as User[];
}

export async function archiveUser(id: string, sebab: string, arkibOleh?: string) {
  return supabase.from('users').update({
    status: 'arkib',
    arkib_pada: new Date().toISOString(),
    sebab_arkib: sebab,
    arkib_oleh: arkibOleh || null,
    updated_at: new Date().toISOString(),
  }).eq('id', id);
}

export async function restoreUser(id: string) {
  return supabase.from('users').update({
    status: 'aktif',
    arkib_pada: null,
    sebab_arkib: null,
    arkib_oleh: null,
    updated_at: new Date().toISOString(),
  }).eq('id', id);
}

const NIL_UUID = '00000000-0000-0000-0000-000000000000';

export async function resetOperationalData(arkibOleh?: string) {
  const errors: string[] = [];
  const tables = [
    'notifications',
    'attendance',
    'leave_records',
    'emergency_requests',
    'sessions',
    'audit_logs',
    'announcements',
  ] as const;

  for (const table of tables) {
    const { error } = await supabase.from(table).delete().neq('id', NIL_UUID);
    if (error) errors.push(`${table}: ${error.message}`);
  }

  const { error: devicesErr } = await supabase.from('devices').delete().neq('id', NIL_UUID);
  if (devicesErr) errors.push(`devices: ${devicesErr.message}`);

  const { error: bioErr } = await supabase.from('biometric_credentials').delete().neq('id', NIL_UUID);
  if (bioErr) errors.push(`biometric_credentials: ${bioErr.message}`);

  const { error: archiveErr } = await supabase
    .from('users')
    .update({
      status: 'arkib',
      arkib_pada: new Date().toISOString(),
      sebab_arkib: 'Reset data operasi sistem',
      arkib_oleh: arkibOleh || null,
      updated_at: new Date().toISOString(),
    })
    .neq('role', 'admin')
    .neq('status', 'arkib');

  if (archiveErr) errors.push(`users: ${archiveErr.message}`);

  return { success: errors.length === 0, errors };
}

export async function createUser(user: Partial<User>) {
  try {
    const result = await adminRequest<{ data: User }>('/api/admin/users', { mode: 'create', user });
    return { data: result.data, error: null };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error : new Error('Gagal menambah pengguna.') };
  }
}

export async function updateUser(id: string, updates: Partial<User>) {
  try {
    const result = await adminRequest<{ data: User }>('/api/admin/users?action=update-user', { id, user: updates });
    return { data: result.data, error: null };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error : new Error('Gagal mengemas kini pengguna.') };
  }
}

export async function appointSystemAdmin(userId: string): Promise<User> {
  const result = await adminRequest<{ data: User }>('/api/admin/users?action=appoint-system-admin', { user_id: userId });
  return result.data;
}

export async function createSuperAdminAttendanceRecord(payload: AttendanceFormPayload) {
  const result = await adminRequest<{ data: Attendance }>('/api/admin/users?action=super-admin-attendance', payload);
  return result.data;
}

export async function deleteUser(id: string) {
  return supabase.from('users').delete().eq('id', id);
}

export async function getAllLocations() {
  const { data } = await supabase.from('locations').select('*').order('nama_lokasi');
  return data || [];
}

export async function getAllDevices() {
  const { data, error } = await supabase
    .from('devices')
    .select('*, users(nama, no_kp, kategori)')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data || [];
}

export async function getSettings() {
  const { data, error } = await supabase.from('settings').select('*').limit(1).single();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateSettings(id: string, updates: Record<string, unknown>) {
  const { data, error } = await supabase.from('settings').update(updates).eq('id', id).select().single();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Tetapan sekolah tidak ditemui atau tidak dapat dikemas kini.');

  const { data: records } = await supabase
    .from('attendance')
    .select('*, users!attendance_user_id_fkey(kategori)')
    .eq('punch_type', 'keluar_sekolah')
    .in('status', ['hadir', 'awal']);

  const recalculated = recalculatePunchOutStatuses((records || []) as Attendance[], data);
  await Promise.all(recalculated
    .filter((record, index) => record.status !== (records?.[index]?.status))
    .map((record) => supabase.from('attendance').update({ status: record.status }).eq('id', record.id)));

  return data;
}

async function requestSchoolLogo(method: 'POST' | 'DELETE', body?: { contentType: string; data: string }) {
  const admin = getAdminUser();
  if (!admin?.sessionToken) throw new Error('Sesi admin telah tamat. Sila log masuk semula.');

  const response = await fetch(`${ADMIN_API_BASE}/api/admin/users?action=school-logo`, {
    method,
    headers: {
      ...getAdminContextHeaders(),
      'Content-Type': 'application/json',
      'x-satria-admin-session': admin.sessionToken,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: 'no-store',
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Logo sekolah tidak dapat dikemas kini.');
  window.dispatchEvent(new Event('satria-school-logo-updated'));
  return result.school_logo as string | null;
}

export function uploadSchoolLogo(contentType: string, data: string) {
  return requestSchoolLogo('POST', { contentType, data });
}

export function removeSchoolLogo() {
  return requestSchoolLogo('DELETE');
}

export async function getAuditLogs(limit = 100) {
  const { data } = await supabase
    .from('audit_logs')
    .select('*, users(nama)')
    .order('created_at', { ascending: false })
    .limit(limit);
  return (data || []) as AuditLog[];
}

export async function getWorkSchedules() {
  const { data } = await supabase
    .from('work_schedules')
    .select('*, users(nama, kategori, no_kp)')
    .order('created_at', { ascending: false });
  return data || [];
}

export async function getLeaveRecords() {
  const { data, error } = await supabase
    .from('leave_records')
    .select('*, users!leave_records_user_id_fkey(nama, kategori, jawatan, role)')
    .order('created_at', { ascending: false });
  if (error) console.error('getLeaveRecords:', error.message);
  return data || [];
}

export async function getAnnouncements() {
  const { data } = await supabase
    .from('announcements')
    .select('*')
    .order('created_at', { ascending: false });
  return data || [];
}

export async function getAttendanceReport(filters: {
  tarikh?: string;
  bulan?: string;
  kategori?: string;
  status?: string;
}) {
  let query = supabase
    .from('attendance')
    .select('*, users!attendance_user_id_fkey(nama, no_kp, jawatan, kategori, bahagian, role)');

  if (filters.tarikh) query = query.eq('tarikh', filters.tarikh);
  if (filters.bulan) {
    const [y, m] = filters.bulan.split('-');
    query = query.gte('tarikh', `${y}-${m}-01`).lte('tarikh', getMonthEndDate(`${y}-${m}`));
  }
  const { data, error } = await query.order('tarikh', { ascending: false }).order('masa', { ascending: false });
  if (error) throw new Error(error.message);
  let results = data || [];
  const { data: settings } = await supabase.from('settings').select('*').limit(1).single();
  results = recalculatePunchOutStatuses(results as Attendance[], settings) as typeof results;
  if (filters.kategori) {
    results = results.filter((r: Attendance) => r.users?.kategori === filters.kategori);
  }
  if (filters.status) {
    results = results.filter((r: Attendance) => r.status === filters.status);
  }
  return results as Attendance[];
}

export type AttendanceFormPayload = {
  user_id: string;
  tarikh: string;
  masa: string;
  punch_type: Attendance['punch_type'];
  status: Attendance['status'];
  lokasi?: string | null;
};

export async function saveAttendanceRecord(payload: AttendanceFormPayload, id?: string) {
  const row = {
    user_id: payload.user_id,
    tarikh: payload.tarikh,
    masa: payload.masa.length === 5 ? `${payload.masa}:00` : payload.masa,
    punch_type: payload.punch_type,
    status: payload.status,
    lokasi: payload.lokasi?.trim() || null,
  };
  if (id) {
    const { error } = await supabase.from('attendance').update(row).eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await supabase.from('attendance').insert({ ...row, device_id: 'admin_manual' });
  if (error) throw new Error(error.message);
}

export async function deleteAttendanceRecord(id: string) {
  const { error } = await supabase.from('attendance').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteDataByTable(table: string, filters?: Record<string, unknown>) {
  let query = supabase.from(table).delete();
  if (filters) {
    Object.entries(filters).forEach(([key, value]) => {
      query = query.eq(key, value);
    });
  }
  const { error } = await query;
  if (error) throw new Error(error.message);
  return { success: true };
}

export async function deleteDataByDateRange(table: string, startDate: string, endDate: string) {
  const { error } = await supabase
    .from(table)
    .delete()
    .gte('created_at', startDate)
    .lte('created_at', endDate);
  if (error) throw new Error(error.message);
  return { success: true };
}

export async function deleteAllDataFromTable(table: string) {
  const NIL_UUID = '00000000-0000-0000-0000-000000000000';
  const { error } = await supabase.from(table).delete().neq('id', NIL_UUID);
  if (error) throw new Error(error.message);
  return { success: true };
}

export async function getDataCount(table: string, filters?: Record<string, unknown>) {
  let query = supabase.from(table).select('*', { count: 'exact', head: true });
  if (filters) {
    Object.entries(filters).forEach(([key, value]) => {
      query = query.eq(key, value);
    });
  }
  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return count || 0;
}
