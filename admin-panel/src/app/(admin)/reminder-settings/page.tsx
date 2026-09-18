'use client';

import { useEffect, useState } from 'react';
import { BellRing, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getReminderConfig, saveReminderConfig, deleteReminderConfig, type ReminderSetting, type ReminderUser, type WeeklySchedule } from '@/lib/reminder-api';

const DAYS = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const HOURS = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'));
const newReminder = (): ReminderSetting => ({ id: `new-${Date.now()}`, role: 'guru', notification_type: 'scheduled_reminder', reminder_time: '06:50', message: '', enabled: true, recipient_mode: 'semua', recipient_user_id: null });

export default function ReminderSettingsPage() {
  const [settings, setSettings] = useState<ReminderSetting[]>([]);
  const [setting, setSetting] = useState<ReminderSetting | null>(null);
  const [schedule, setSchedule] = useState<WeeklySchedule[]>([]);
  const [users, setUsers] = useState<ReminderUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const load = () => getReminderConfig().then((data) => { setSettings(data.settings); setSchedule(data.schedule); setUsers(data.users); }).catch((error) => setMessage(error.message)).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const toggleDay = (day: number, enabled: boolean) => setSchedule((items) => items.some((item) => item.day_of_week === day) ? items.map((item) => item.day_of_week === day ? { ...item, enabled } : item) : [...items, { id: `new-${day}`, day_of_week: day, enabled }]);
  const updateTime = (hour: string, minute: string, period: string) => {
    if (!setting) return;
    let hour24 = Number(hour) % 12;
    if (period === 'PM') hour24 += 12;
    setSetting({ ...setting, reminder_time: `${String(hour24).padStart(2, '0')}:${minute}` });
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); if (!setting) return;
    setSaving(true); setMessage('');
    try { await saveReminderConfig({ setting, schedule }); setMessage('Reminder berjaya disimpan.'); setSetting(null); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Gagal menyimpan reminder.'); }
    finally { setSaving(false); }
  };
  const remove = async (id: string) => {
    if (!window.confirm('Padam reminder ini?')) return;
    try { await deleteReminderConfig(id); setMessage('Reminder berjaya dipadam.'); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Gagal memadam reminder.'); }
  };
  const recipient = (item: ReminderSetting) => item.recipient_mode === 'individu' ? users.find((user) => user.id === item.recipient_user_id)?.nama || 'Individu tidak dipilih' : item.recipient_mode === 'semua' ? 'Semua pengguna aktif' : item.recipient_mode.toUpperCase();
  const pickerValues = setting ? setting.reminder_time.split(':').map(Number) : [6, 50];
  const pickerHour = String(pickerValues[0] % 12 || 12).padStart(2, '0');
  const pickerMinute = String(pickerValues[1]).padStart(2, '0');
  const pickerPeriod = pickerValues[0] < 12 ? 'AM' : 'PM';

  return <div><Header title="Pengurusan Reminder" subtitle="Urus reminder automatik mengikut penerima, masa dan hari" /><div className="p-4 lg:p-8 space-y-6">
    {loading ? <p>Memuatkan tetapan...</p> : <>
      <div className="flex justify-end"><Button type="button" onClick={() => setSetting(newReminder())}><Plus className="h-4 w-4" /> Tambah Reminder</Button></div>
      <Card><CardHeader><CardTitle>Maklumat Reminder</CardTitle></CardHeader><CardContent>{settings.length ? <div className="space-y-3">{settings.map((item) => <div key={item.id} className="rounded-lg border p-4"><div className="flex items-start justify-between gap-4"><div className="grid flex-1 gap-2 text-sm sm:grid-cols-2"><div><span className="text-gray-500">Status:</span> <strong className={item.enabled ? 'text-green-600' : 'text-gray-500'}>{item.enabled ? 'Ada · Aktif' : 'Ada · Tidak aktif'}</strong></div><div><span className="text-gray-500">Penerima:</span> <strong>{recipient(item)}</strong></div><div><span className="text-gray-500">Masa:</span> <strong>{item.reminder_time}</strong></div><div><span className="text-gray-500">Mesej:</span> <strong>{item.message}</strong></div></div><div className="flex gap-1"><Button type="button" variant="ghost" size="sm" onClick={() => setSetting({ ...item, reminder_time: item.reminder_time.slice(0, 5) })}><Pencil className="h-4 w-4" /></Button><Button type="button" variant="ghost" size="sm" onClick={() => remove(item.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button></div></div></div>)}</div> : <p className="text-sm text-gray-500">Tiada reminder.</p>}</CardContent></Card>
      {setting && <form onSubmit={save} className="max-w-3xl space-y-6"><Card><CardHeader><CardTitle>{String(setting.id).startsWith('new-') ? 'Tambah Reminder' : 'Edit Reminder'}</CardTitle></CardHeader><CardContent className="space-y-5"><div><label className="text-sm font-medium">Penerima</label><select value={setting.recipient_mode} onChange={(event) => setSetting({ ...setting, recipient_mode: event.target.value as ReminderSetting['recipient_mode'], recipient_user_id: null })} className="mt-1 flex h-10 w-full rounded-lg border px-3 text-sm"><option value="semua">Pukal - Semua pengguna aktif</option><option value="guru">Pukal - Guru</option><option value="akp">Pukal - AKP</option><option value="individu">Individu</option></select></div>{setting.recipient_mode === 'individu' && <div><label className="text-sm font-medium">Pilih pengguna</label><select value={setting.recipient_user_id || ''} onChange={(event) => setSetting({ ...setting, recipient_user_id: event.target.value || null })} className="mt-1 flex h-10 w-full rounded-lg border px-3 text-sm" required><option value="">Pilih pengguna...</option>{users.map((user) => <option key={user.id} value={user.id}>{user.nama} ({user.kategori || 'pengguna'})</option>)}</select></div>}<div><label className="text-sm font-medium">Mesej reminder</label><textarea value={setting.message} onChange={(event) => setSetting({ ...setting, message: event.target.value })} rows={4} maxLength={2000} required className="mt-1 flex w-full rounded-lg border px-3 py-2 text-sm" /></div><div><label className="text-sm font-medium">Masa reminder</label><div className="mt-1 grid grid-cols-3 gap-2"><select aria-label="Jam" value={pickerHour} onChange={(event) => updateTime(event.target.value, pickerMinute, pickerPeriod)} className="h-10 rounded-lg border px-3 text-sm">{HOURS.map((hour) => <option key={hour}>{hour}</option>)}</select><select aria-label="Minit" value={pickerMinute} onChange={(event) => updateTime(pickerHour, event.target.value, pickerPeriod)} className="h-10 rounded-lg border px-3 text-sm">{MINUTES.map((minute) => <option key={minute}>{minute}</option>)}</select><select aria-label="AM/PM" value={pickerPeriod} onChange={(event) => updateTime(pickerHour, pickerMinute, event.target.value)} className="h-10 rounded-lg border px-3 text-sm"><option>AM</option><option>PM</option></select></div></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{DAYS.map((day, index) => <label key={day} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(schedule.find((item) => item.day_of_week === index)?.enabled)} onChange={(event) => toggleDay(index, event.target.checked)} /> {day}</label>)}</div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={setting.enabled} onChange={(event) => setSetting({ ...setting, enabled: event.target.checked })} /> Aktifkan reminder</label></CardContent></Card><div className="flex gap-2"><Button type="submit" disabled={saving}><Save className="h-4 w-4" /> Simpan Reminder</Button><Button type="button" variant="outline" onClick={() => setSetting(null)}>Batal</Button></div></form>}
      {message && <p className="rounded-lg border border-primary/20 bg-primary-50 p-3 text-sm">{message}</p>}
    </>}
  </div></div>;
}
