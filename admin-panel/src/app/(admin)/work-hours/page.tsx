'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Plus, Pencil, Trash2, Clock, Info } from 'lucide-react';
import { getWorkSchedules, getAllUsers } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { WorkSchedule, User } from '@/types';

const HARI_OPTIONS = ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'];

export default function WorkHoursPage() {
  const [schedules, setSchedules] = useState<WorkSchedule[]>([]);
  const [akpUsers, setAkpUsers] = useState<User[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<WorkSchedule | null>(null);
  const [form, setForm] = useState<{
    user_id: string; nama_syif: string; masa_masuk: string; masa_keluar: string;
    waktu_fleksi: boolean; fleksi_minit: number; hari_bekerja: string[];
    status: WorkSchedule['status'];
  }>({
    user_id: '', nama_syif: '', masa_masuk: '07:30', masa_keluar: '16:30',
    waktu_fleksi: false, fleksi_minit: 15, hari_bekerja: ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat'],
    status: 'aktif',
  });

  const load = async () => {
    const [schedData, users] = await Promise.all([
      getWorkSchedules(),
      getAllUsers('akp'),
    ]);
    setSchedules(schedData as WorkSchedule[]);
    setAkpUsers(users);
  };

  useEffect(() => { load(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...form, updated_at: new Date().toISOString() };
    if (editing) {
      await supabase.from('work_schedules').update(payload).eq('id', editing.id);
    } else {
      await supabase.from('work_schedules').insert(payload);
    }
    setShowForm(false);
    setEditing(null);
    resetForm();
    load();
  };

  const resetForm = () => setForm({
    user_id: '', nama_syif: '', masa_masuk: '07:30', masa_keluar: '16:30',
    waktu_fleksi: false, fleksi_minit: 15, hari_bekerja: ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat'],
    status: 'aktif',
  });

  const handleEdit = (s: WorkSchedule) => {
    setEditing(s);
    setForm({
      user_id: s.user_id, nama_syif: s.nama_syif,
      masa_masuk: s.masa_masuk?.slice(0, 5) || '07:30',
      masa_keluar: s.masa_keluar?.slice(0, 5) || '16:30',
      waktu_fleksi: s.waktu_fleksi, fleksi_minit: s.fleksi_minit,
      hari_bekerja: s.hari_bekerja || [], status: s.status,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm('Padam jadual waktu bekerja ini?')) {
      await supabase.from('work_schedules').delete().eq('id', id);
      load();
    }
  };

  const toggleHari = (hari: string) => {
    setForm(f => ({
      ...f,
      hari_bekerja: f.hari_bekerja.includes(hari)
        ? f.hari_bekerja.filter(h => h !== hari)
        : [...f.hari_bekerja, hari],
    }));
  };

  return (
    <div>
      <Header title="Waktu Bekerja" subtitle="Jadual waktu bekerja AKP" />
      <div className="p-4 lg:p-8 space-y-6">
        <Card className="border-primary/20 bg-primary-50">
          <CardContent className="pt-6 flex items-start gap-3">
            <Info className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-primary-800">Nota: Guru</p>
              <p className="text-sm text-primary-700 mt-1">
                Guru tidak mempunyai waktu bekerja tetap. Kehadiran guru berdasarkan jadual waktu kelas dan punch masuk/keluar kelas.
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button size="sm" onClick={() => { setEditing(null); resetForm(); setShowForm(true); }}>
            <Plus className="h-4 w-4" /> Tambah Jadual
          </Button>
        </div>

        {showForm && (
          <Card>
            <CardHeader><CardTitle>{editing ? 'Kemaskini Jadual' : 'Tambah Jadual Waktu Bekerja'}</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="text-sm font-medium">Pegawai AKP</label>
                  <select value={form.user_id} onChange={e => setForm({ ...form, user_id: e.target.value })} className="flex h-10 w-full rounded-lg border px-3 text-sm" required>
                    <option value="">Pilih AKP</option>
                    {akpUsers.map(u => <option key={u.id} value={u.id}>{u.nama}</option>)}
                  </select>
                </div>
                <div><label className="text-sm font-medium">Nama Syif</label><Input value={form.nama_syif} onChange={e => setForm({ ...form, nama_syif: e.target.value })} placeholder="cth: Syif A" required /></div>
                <div><label className="text-sm font-medium">Masa Masuk</label><Input type="time" value={form.masa_masuk} onChange={e => setForm({ ...form, masa_masuk: e.target.value })} required /></div>
                <div><label className="text-sm font-medium">Masa Keluar</label><Input type="time" value={form.masa_keluar} onChange={e => setForm({ ...form, masa_keluar: e.target.value })} required /></div>
                <div className="flex items-center gap-3 pt-6">
                  <input type="checkbox" id="fleksi" checked={form.waktu_fleksi} onChange={e => setForm({ ...form, waktu_fleksi: e.target.checked })} className="h-4 w-4 rounded" />
                  <label htmlFor="fleksi" className="text-sm font-medium">Waktu Fleksi</label>
                </div>
                {form.waktu_fleksi && (
                  <div><label className="text-sm font-medium">Fleksi (minit)</label><Input type="number" value={form.fleksi_minit} onChange={e => setForm({ ...form, fleksi_minit: Number(e.target.value) })} min={0} /></div>
                )}
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="text-sm font-medium">Hari Bekerja</label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {HARI_OPTIONS.map(h => (
                      <button key={h} type="button" onClick={() => toggleHari(h)}
                        className={`px-3 py-1 rounded-full text-xs font-medium border ${form.hari_bekerja.includes(h) ? 'bg-primary text-white border-primary' : 'bg-white text-gray-600'}`}>
                        {h}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
                  <Button type="submit">{editing ? 'Kemaskini' : 'Simpan'}</Button>
                  <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Batal</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Clock className="h-5 w-5" /> Jadual Waktu Bekerja AKP</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-gray-500">
                    <th className="pb-3 font-medium">Nama</th>
                    <th className="pb-3 font-medium">Syif</th>
                    <th className="pb-3 font-medium">Masa Masuk</th>
                    <th className="pb-3 font-medium">Masa Keluar</th>
                    <th className="pb-3 font-medium">Waktu Fleksi</th>
                    <th className="pb-3 font-medium">Hari Bekerja</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {schedules.length === 0 ? (
                    <tr><td colSpan={8} className="py-8 text-center text-gray-400">Tiada jadual waktu bekerja</td></tr>
                  ) : schedules.map(s => (
                    <tr key={s.id} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="py-3 font-medium">{s.users?.nama || '-'}</td>
                      <td className="py-3">{s.nama_syif}</td>
                      <td className="py-3">{s.masa_masuk?.slice(0, 5)}</td>
                      <td className="py-3">{s.masa_keluar?.slice(0, 5)}</td>
                      <td className="py-3">
                        {s.waktu_fleksi ? <Badge variant="info">{s.fleksi_minit} min</Badge> : <Badge variant="muted">Tidak</Badge>}
                      </td>
                      <td className="py-3 text-xs">{s.hari_bekerja?.join(', ')}</td>
                      <td className="py-3"><Badge variant={s.status === 'aktif' ? 'success' : 'muted'}>{s.status === 'aktif' ? 'Aktif' : 'Tidak Aktif'}</Badge></td>
                      <td className="py-3">
                        <div className="flex gap-1">
                          <Button variant="ghost" size="sm" onClick={() => handleEdit(s)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="sm" onClick={() => handleDelete(s.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
