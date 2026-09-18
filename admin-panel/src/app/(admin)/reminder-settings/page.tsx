'use client';

import { useEffect, useState } from 'react';
import { BellRing, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  getReminderConfig,
  saveReminderConfig,
  saveAutomaticReminderConfig,
  deleteReminderConfig,
  testReminder,
  type ReminderSetting,
  type ReminderUser,
  type WeeklySchedule,
} from '@/lib/reminder-api';

const DAYS = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

const newReminder = (): ReminderSetting => ({
  id: `new-${Date.now()}`,
  role: 'guru',
  notification_type: 'scheduled_reminder',
  reminder_time: '06:50',
  message: '',
  enabled: true,
  recipient_mode: 'semua',
  recipient_user_id: null,
});

export default function ReminderSettingsPage() {
  const [automatic, setAutomatic] = useState<ReminderSetting[]>([]);
  const [scheduled, setScheduled] = useState<ReminderSetting[]>([]);
  const [setting, setSetting] = useState<ReminderSetting | null>(null);
  const [schedule, setSchedule] = useState<WeeklySchedule[]>([]);
  const [users, setUsers] = useState<ReminderUser[]>([]);
  const [testUser, setTestUser] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const load = async () => {
    try {
      const data = await getReminderConfig();
      const normalized = data.settings.map((item) => ({
        ...item,
        reminder_time: item.reminder_time.slice(0, 5),
      }));
      setAutomatic(normalized.filter((item) => item.notification_type === 'punch_in_reminder'));
      setScheduled(normalized.filter((item) => item.notification_type === 'scheduled_reminder'));
      setSchedule(data.schedule);
      setUsers(data.users);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal memuatkan tetapan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const toggleDay = (day: number, enabled: boolean) => {
    setSchedule((items) =>
      items.some((item) => item.day_of_week === day)
        ? items.map((item) => item.day_of_week === day ? { ...item, enabled } : item)
        : [...items, { id: `new-${day}`, day_of_week: day, enabled }]
    );
  };

  const updateTime = (hour: string, minute: string, period: string) => {
    if (!setting) return;
    let hour24 = Number(hour) % 12;
    if (period === 'PM') hour24 += 12;
    setSetting({ ...setting, reminder_time: `${String(hour24).padStart(2, '0')}:${minute}` });
  };

  const saveScheduled = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!setting) return;
    setSaving(true);
    setMessage('');
    try {
      await saveReminderConfig({ setting, schedule });
      setMessage('Reminder berjaya disimpan.');
      setSetting(null);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal menyimpan reminder.');
    } finally {
      setSaving(false);
    }
  };

  const saveAutomatic = async () => {
    setSaving(true);
    setMessage('');
    try {
      await saveAutomaticReminderConfig({ settings: automatic, schedule });
      setMessage('Tetapan punch-in automatik berjaya disimpan.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal menyimpan tetapan automatik.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm('Padam reminder ini?')) return;
    try {
      await deleteReminderConfig(id);
      setMessage('Reminder berjaya dipadam.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal memadam reminder.');
    }
  };

  const sendTest = async () => {
    if (!testUser) {
      setMessage('Pilih pengguna untuk ujian.');
      return;
    }
    try {
      await testReminder(testUser);
      setMessage('Ujian reminder berjaya dihantar.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Ujian reminder gagal.');
    }
  };

  const recipient = (item: ReminderSetting) =>
    item.recipient_mode === 'individu'
      ? users.find((user) => user.id === item.recipient_user_id)?.nama || 'Individu tidak dipilih'
      : item.recipient_mode === 'semua'
        ? 'Semua pengguna aktif'
        : item.recipient_mode.toUpperCase();

  const pickerValues = setting ? setting.reminder_time.split(':').map(Number) : [6, 50];
  const pickerHour = String(pickerValues[0] % 12 || 12).padStart(2, '0');
  const pickerMinute = String(pickerValues[1]).padStart(2, '0');
  const pickerPeriod = pickerValues[0] < 12 ? 'AM' : 'PM';

  return (
    <div>
      <Header title="Pengurusan Reminder" subtitle="Urus reminder automatik dan reminder berjadual" />

      <div className="p-4 lg:p-8 space-y-6">
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 font-semibold text-amber-900">
            <BellRing className="h-5 w-5 text-amber-600" />
            Peringatan Punch-In Automatik
          </div>
          <p className="mt-1 text-sm text-amber-800">
            Sistem mengingatkan Guru/AKP yang masih belum punch masuk mengikut masa yang ditetapkan.
          </p>
        </div>

        {loading ? <p>Memuatkan tetapan...</p> : (
          <>
            <Card>
              <CardHeader><CardTitle>Reminder Punch-In Automatik</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {automatic.length ? automatic.map((item, index) => (
                  <div key={item.id} className="rounded-lg border p-4 space-y-3">
                    <strong>{item.role === 'guru' ? 'Guru' : 'AKP'}</strong>

                    <div>
                      <label className="text-sm font-medium">Masa reminder</label>
                      <Input
                        type="time"
                        value={item.reminder_time}
                        onChange={(e) => setAutomatic((items) =>
                          items.map((entry, i) => i === index
                            ? { ...entry, reminder_time: e.target.value }
                            : entry
                          )
                        )}
                      />
                    </div>

                    <div>
                      <label className="text-sm font-medium">Mesej reminder</label>
                      <textarea
                        value={item.message}
                        onChange={(e) => setAutomatic((items) =>
                          items.map((entry, i) => i === index
                            ? { ...entry, message: e.target.value }
                            : entry
                          )
                        )}
                        rows={3}
                        maxLength={2000}
                        className="mt-1 flex w-full rounded-lg border px-3 py-2 text-sm"
                      />
                      <p className="mt-1 text-xs text-gray-500">
                        Placeholder: {'{nama}'}, {'{role}'}, {'{masa}'}, {'{tarikh}'}
                      </p>
                    </div>

                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) => setAutomatic((items) =>
                          items.map((entry, i) => i === index
                            ? { ...entry, enabled: e.target.checked }
                            : entry
                          )
                        )}
                      />
                      Aktif
                    </label>
                  </div>
                )) : <p className="text-sm text-gray-500">Tiada tetapan punch-in automatik.</p>}

                <Button type="button" onClick={saveAutomatic} disabled={saving || !automatic.length}>
                  <Save className="h-4 w-4" />
                  {saving ? 'Menyimpan...' : 'Simpan Punch-In Automatik'}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Hari Reminder Mingguan</CardTitle></CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {DAYS.map((day, index) => (
                  <label key={day} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={Boolean(schedule.find((item) => item.day_of_week === index)?.enabled)}
                      onChange={(e) => toggleDay(index, e.target.checked)}
                    />
                    {day}
                  </label>
                ))}
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button type="button" onClick={() => setSetting(newReminder())}>
                <Plus className="h-4 w-4" /> Tambah Reminder
              </Button>
            </div>

            <Card>
              <CardHeader><CardTitle>Reminder Berjadual</CardTitle></CardHeader>
              <CardContent>
                {scheduled.length ? (
                  <div className="space-y-3">
                    {scheduled.map((item) => (
                      <div key={item.id} className="rounded-lg border p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="grid flex-1 gap-2 text-sm sm:grid-cols-2">
                            <div>Status: <strong>{item.enabled ? 'Aktif' : 'Tidak aktif'}</strong></div>
                            <div>Penerima: <strong>{recipient(item)}</strong></div>
                            <div>Masa: <strong>{item.reminder_time}</strong></div>
                            <div>Mesej: <strong>{item.message}</strong></div>
                          </div>

                          <div className="flex gap-1">
                            <Button type="button" variant="ghost" size="sm" onClick={() => setSetting({ ...item })}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button type="button" variant="ghost" size="sm" onClick={() => remove(item.id)}>
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : <p className="text-sm text-gray-500">Tiada reminder berjadual.</p>}
              </CardContent>
            </Card>

            {setting && (
              <form onSubmit={saveScheduled} className="max-w-3xl space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>{String(setting.id).startsWith('new-') ? 'Tambah Reminder' : 'Edit Reminder'}</CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-5">
                    <div>
                      <label className="text-sm font-medium">Penerima</label>
                      <select
                        value={setting.recipient_mode}
                        onChange={(e) => setSetting({
                          ...setting,
                          recipient_mode: e.target.value as ReminderSetting['recipient_mode'],
                          recipient_user_id: null,
                        })}
                        className="mt-1 flex h-10 w-full rounded-lg border px-3 text-sm"
                      >
                        <option value="semua">Pukal - Semua pengguna aktif</option>
                        <option value="guru">Pukal - Guru</option>
                        <option value="akp">Pukal - AKP</option>
                        <option value="individu">Individu</option>
                      </select>
                    </div>

                    {setting.recipient_mode === 'individu' && (
                      <div>
                        <label className="text-sm font-medium">Pilih pengguna</label>
                        <select
                          value={setting.recipient_user_id || ''}
                          onChange={(e) => setSetting({ ...setting, recipient_user_id: e.target.value || null })}
                          className="mt-1 flex h-10 w-full rounded-lg border px-3 text-sm"
                          required
                        >
                          <option value="">Pilih pengguna...</option>
                          {users.map((user) => (
                            <option key={user.id} value={user.id}>
                              {user.nama} ({user.kategori || 'pengguna'})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="text-sm font-medium">Mesej reminder</label>
                      <textarea
                        value={setting.message}
                        onChange={(e) => setSetting({ ...setting, message: e.target.value })}
                        rows={4}
                        maxLength={2000}
                        required
                        className="mt-1 flex w-full rounded-lg border px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="text-sm font-medium">Masa reminder</label>
                      <div className="mt-1 grid grid-cols-3 gap-2">
                        <select value={pickerHour} onChange={(e) => updateTime(e.target.value, pickerMinute, pickerPeriod)} className="h-10 rounded-lg border px-3 text-sm">
                          {HOURS.map((hour) => <option key={hour}>{hour}</option>)}
                        </select>
                        <select value={pickerMinute} onChange={(e) => updateTime(pickerHour, e.target.value, pickerPeriod)} className="h-10 rounded-lg border px-3 text-sm">
                          {MINUTES.map((minute) => <option key={minute}>{minute}</option>)}
                        </select>
                        <select value={pickerPeriod} onChange={(e) => updateTime(pickerHour, pickerMinute, e.target.value)} className="h-10 rounded-lg border px-3 text-sm">
                          <option>AM</option><option>PM</option>
                        </select>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={setting.enabled}
                        onChange={(e) => setSetting({ ...setting, enabled: e.target.checked })}
                      />
                      Aktifkan reminder
                    </label>
                  </CardContent>
                </Card>

                <div className="flex gap-2">
                  <Button type="submit" disabled={saving}><Save className="h-4 w-4" /> Simpan Reminder</Button>
                  <Button type="button" variant="outline" onClick={() => setSetting(null)}>Batal</Button>
                </div>
              </form>
            )}

            <Card>
              <CardHeader><CardTitle>Ujian Notification</CardTitle></CardHeader>
              <CardContent className="flex flex-wrap items-end gap-3">
                <div className="min-w-64">
                  <label className="text-sm font-medium">Pengguna penerima</label>
                  <select value={testUser} onChange={(e) => setTestUser(e.target.value)} className="mt-1 flex h-10 w-full rounded-lg border px-3 text-sm">
                    <option value="">Pilih pengguna...</option>
                    {users.map((user) => (
                      <option key={user.id} value={user.id}>{user.nama} ({user.kategori || 'pengguna'})</option>
                    ))}
                  </select>
                </div>

                <Button type="button" variant="outline" onClick={sendTest}>
                  <BellRing className="h-4 w-4" /> Hantar Ujian
                </Button>
              </CardContent>
            </Card>

            {message && <p className="rounded-lg border border-primary/20 bg-primary-50 p-3 text-sm">{message}</p>}
          </>
        )}
      </div>
    </div>
  );
}
