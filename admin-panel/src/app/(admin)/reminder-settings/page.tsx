'use client';

import { useEffect, useState } from 'react';
import { BellRing, Plus, Save, Trash2 } from 'lucide-react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getReminderConfig, saveReminderConfig, testReminder, type ReminderSetting, type ReminderUser, type WeeklySchedule } from '@/lib/reminder-api';

const DAYS = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];

export default function ReminderSettingsPage() {
  const [settings, setSettings] = useState<ReminderSetting[]>([]);
  const [schedule, setSchedule] = useState<WeeklySchedule[]>([]);
  const [users, setUsers] = useState<ReminderUser[]>([]);
  const [testUser, setTestUser] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    getReminderConfig().then((data) => {
      setSettings(data.settings.map((item) => ({ ...item, reminder_time: item.reminder_time.slice(0, 5) })));
      setSchedule(data.schedule);
      setUsers(data.users);
    }).catch((error) => setMessage(error.message)).finally(() => setLoading(false));
  }, []);

  const updateSetting = (role: 'guru' | 'akp', patch: Partial<ReminderSetting>) => {
    setSettings((items) => items.map((item) => item.role === role ? { ...item, ...patch } : item));
  };

  const sendTest = async () => {
    if (!testUser) return setMessage('Pilih pengguna untuk ujian.');
    try { await testReminder(testUser); setMessage('Ujian reminder berjaya dihantar.'); } catch (error) { setMessage(error instanceof Error ? error.message : 'Ujian reminder gagal.'); }
  };

  const addReminder = () => setSettings((items) => [...items, { id: `new-${Date.now()}`, role: 'guru', notification_type: 'custom_reminder', reminder_time: '08:00', message: '', enabled: false }]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true); setMessage('');
    try {
      await saveReminderConfig({ settings, schedule });
      setMessage('Tetapan reminder berjaya disimpan.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Gagal menyimpan tetapan.'); }
    finally { setSaving(false); }
  };

  return <div>
    <Header title="Pengurusan Reminder" subtitle="Konfigurasi push reminder punch in" />
    <div className="p-4 lg:p-8 space-y-6">
      {/* Banner Peringatan Automatik 10 Minit */}
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
        <div className="flex items-center gap-2 font-semibold text-amber-900">
          <BellRing className="h-5 w-5 text-amber-600" />
          Peringatan Automatik 10 Minit Sebelum Lewat
        </div>
        <p className="mt-1 text-sm text-amber-800">
          Sistem secara automatik akan mengingatkan Guru/AKP tepat <strong>10 minit sebelum waktu mula</strong> (cth: jam 06:50 untuk Guru 07:00, dan 07:50 untuk AKP 08:00) sekiranya belum punch masuk. Anda boleh mengubah waktu mula pada menu <strong>Waktu Bekerja</strong> atau <strong>Tetapan Sistem</strong>.
        </p>
      </div>

      {loading ? <p>Memuatkan tetapan...</p> : <form onSubmit={save} className="space-y-6">
        <div className="flex justify-end"><Button type="button" variant="outline" onClick={addReminder}><Plus className="h-4 w-4" /> Tambah Reminder</Button></div>
        <div className="grid gap-6 lg:grid-cols-2">
          {settings.map((item, index) => {
            return <Card key={item.id || `${item.role}-${item.notification_type}-${index}`}>
              <CardHeader><CardTitle className="flex items-center gap-2"><BellRing className="h-5 w-5" /> {item.role === 'guru' ? 'Guru' : 'AKP'} · {item.notification_type}</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div><label className="text-sm font-medium">Role</label><select value={item.role} onChange={(e) => setSettings((items) => items.map((entry, i) => i === index ? { ...entry, role: e.target.value as 'guru' | 'akp' } : entry))} className="mt-1 flex h-10 w-full rounded-lg border px-3 text-sm"><option value="guru">Guru</option><option value="akp">AKP</option></select></div>
                <div><label className="text-sm font-medium">Jenis reminder</label><Input value={item.notification_type} onChange={(e) => setSettings((items) => items.map((entry, i) => i === index ? { ...entry, notification_type: e.target.value } : entry))} required /></div>
                <div><label className="text-sm font-medium">Masa reminder</label><Input type="time" value={item.reminder_time} onChange={(e) => setSettings((items) => items.map((entry, i) => i === index ? { ...entry, reminder_time: e.target.value } : entry))} required /></div>
                <div><label className="text-sm font-medium">Mesej reminder</label><textarea value={item.message} onChange={(e) => setSettings((items) => items.map((entry, i) => i === index ? { ...entry, message: e.target.value } : entry))} rows={4} maxLength={2000} required className="mt-1 flex w-full rounded-lg border px-3 py-2 text-sm" /><p className="mt-1 text-xs text-gray-500">Placeholder: {'{nama}'}, {'{role}'}, {'{masa}'}, {'{tarikh}'}</p></div>
                <div className="flex items-center justify-between"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={item.enabled} onChange={(e) => setSettings((items) => items.map((entry, i) => i === index ? { ...entry, enabled: e.target.checked } : entry))} /> Aktif</label>{!['guru', 'akp'].includes(item.role) || item.notification_type !== 'punch_in_reminder' ? <Button type="button" variant="ghost" size="sm" onClick={() => setSettings((items) => items.filter((_, i) => i !== index))}><Trash2 className="h-4 w-4 text-red-500" /></Button> : null}</div>
              </CardContent>
            </Card>;
          })}
        </div>
        <Card><CardHeader><CardTitle>Hari reminder mingguan</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {DAYS.map((day, index) => { const item = schedule.find((entry) => entry.day_of_week === index); return <label key={day} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(item?.enabled)} onChange={(e) => setSchedule((items) => items.map((entry) => entry.day_of_week === index ? { ...entry, enabled: e.target.checked } : entry))} /> {day}</label>; })}
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Ujian notification</CardTitle></CardHeader><CardContent className="flex flex-wrap items-end gap-3"><div className="min-w-64"><label className="text-sm font-medium">Pengguna penerima</label><select value={testUser} onChange={(e) => setTestUser(e.target.value)} className="mt-1 flex h-10 w-full rounded-lg border px-3 text-sm"><option value="">Pilih pengguna...</option>{users.map((user) => <option key={user.id} value={user.id}>{user.nama} ({user.kategori || 'pengguna'})</option>)}</select></div><Button type="button" variant="outline" onClick={sendTest}><BellRing className="h-4 w-4" /> Hantar Ujian</Button></CardContent></Card>
        {message && <p className="rounded-lg border border-primary/20 bg-primary-50 p-3 text-sm">{message}</p>}
        <Button type="submit" disabled={saving}><Save className="h-4 w-4" /> {saving ? 'Menyimpan...' : 'Simpan Perubahan'}</Button>
      </form>}
    </div>
  </div>;
}