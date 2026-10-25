import { ADMIN_API_BASE, getAdminContextHeaders, getAdminUser } from './auth';

const API_BASE = ADMIN_API_BASE;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const user = getAdminUser();
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-satria-admin-session': user?.sessionToken || '',
      ...getAdminContextHeaders(),
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Permintaan gagal.');
  return body as T;
}

export type ReminderSetting = {
  id: string;
  role: 'guru' | 'akp';
  notification_type: string;
  reminder_time: string;
  message: string;
  enabled: boolean;
  recipient_mode: 'individu' | 'semua' | 'guru' | 'akp';
  recipient_user_id: string | null;
};

export type WeeklySchedule = { id: string; day_of_week: number; enabled: boolean };

export type CalendarEntry = {
  id: string;
  calendar_date: string;
  school_id?: string | null;
  holiday_type?: string | null;
  day_type: string;
  is_working_day: boolean;
  description: string | null;
};

export type ReminderUser = { id: string; nama: string; kategori: string | null };

export const getReminderConfig = () => request<{ settings: ReminderSetting[]; schedule: WeeklySchedule[]; users: ReminderUser[] }>('/api/admin/reminders');
export const saveReminderConfig = (payload: { setting: ReminderSetting; schedule: WeeklySchedule[] }) => request<{ ok: boolean }>('/api/admin/reminders', { method: 'PUT', body: JSON.stringify(payload) });
export const saveAutomaticReminderConfig = (payload: { settings: ReminderSetting[]; schedule: WeeklySchedule[] }) => request<{ ok: boolean }>('/api/admin/reminders', { method: 'PUT', body: JSON.stringify(payload) });
export const deleteReminderConfig = (id: string) => request<{ ok: boolean }>('/api/admin/reminders', { method: 'DELETE', body: JSON.stringify({ id }) });
export const testReminder = (user_id: string) => request<{ ok: boolean }>('/api/admin/test-reminder', { method: 'POST', body: JSON.stringify({ user_id }) });
export const getCalendar = (year: number) => request<{ calendar: CalendarEntry[] }>(`/api/admin/calendar?year=${year}`);
export const saveCalendarEntry = (entry: Partial<CalendarEntry> & { end_date?: string; calendar_date: string; day_type: string; is_working_day: boolean }) => request<{ ok: boolean }>('/api/admin/calendar', { method: 'PUT', body: JSON.stringify(entry) });
export const deleteCalendarEntry = (calendar_date: string, end_date?: string) => request<{ ok: boolean }>('/api/admin/calendar', { method: 'DELETE', body: JSON.stringify({ calendar_date, end_date }) });
export const importCalendarBulk = (entries: { start: string; end: string; holiday_type: string; description: string; is_working_day: boolean }[]) => request<{ ok: boolean; rows: number; days: number }>('/api/admin/calendar', { method: 'POST', body: JSON.stringify({ action: 'bulk-import', entries }) });
