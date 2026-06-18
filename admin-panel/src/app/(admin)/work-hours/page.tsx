'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Plus, Pencil, Trash2, Clock, Save } from 'lucide-react';
import { getWorkSchedules, getAllUsers, getSettings, updateSettings } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { KATEGORI_LABELS } from '@/lib/utils';
import type { WorkSchedule, User, Settings } from '@/types';

const HARI_OPTIONS = ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'];

type Tab = 'guru' | 'akp';

const defaultForm = {
  user_id: '',
  kategori: 'guru' as Tab,
  nama_syif: '',
  masa_masuk: '07:30',
  masa_keluar: '13:45',
  waktu_fleksi: false,
  fleksi_minit: 15,
  hari_bekerja: ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat'] as string[],
  status: 'aktif' as WorkSchedule['status'],
};

function ScheduleTable({
  rows,
  showSyif,
  onEdit,
  onDelete,
}: {
  rows: WorkSchedule[];
  showSyif: boolean;
  onEdit: (s: WorkSchedule) => void;
  onDelete: (id: string) => void;
}) {
  const colSpan = showSyif ? 8 : 7;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-gray-500">
            <th className="pb-3 font-medium">Nama</th>
            {showSyif && <th className="pb-3 font-medium">Syif</th>}
            <th className="pb-3 font-medium">Masa Masuk</th>
            <th className="pb-3 font-medium">Masa Keluar</th>
            <th className="pb-3 font-medium">Waktu Fleksi</th>
            <th className="pb-3 font-medium">Hari Bekerja</th>
            <th className="pb-3 font-medium">Status</th>
            <th className="pb-3 font-medium">Tindakan</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={colSpan} className="py-8 text-center text-gray-400">
                Tiada jadual waktu bekerja
              </td>
            </tr>
          ) : (
            rows.map((s) => (
              <tr key={s.id} className="border-b last:border-0 hover:bg-gray-50">
                <td className="py-3 font-medium">{s.users?.nama || '-'}</td>
                {showSyif && <td className="py-3">{s.nama_syif}</td>}
                <td className="py-3">{s.masa_masuk?.slice(0, 5)}</td>
                <td className="py-3">{s.masa_keluar?.slice(0, 5)}</td>
                <td className="py-3">
                  {s.waktu_fleksi ? (
                    <Badge variant="info">{s.fleksi_minit} min</Badge>
                  ) : (
                    <Badge variant="muted">Tidak</Badge>
                  )}
                </td>
                <td className="py-3 text-xs">{s.hari_bekerja?.join(', ')}</td>
                <td className="py-3">
                  <Badge variant={s.status === 'aktif' ? 'success' : 'muted'}>
                    {s.status === 'aktif' ? 'Aktif' : 'Tidak Aktif'}
                  </Badge>
                </td>
                <td className="py-3">
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => onEdit(s)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => onDelete(s.id)}>
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function WorkHoursPage() {
  const [tab, setTab] = useState<Tab>('guru');
  const [schedules, setSchedules] = useState<WorkSchedule[]>([]);
  const [guruUsers, setGuruUsers] = useState<User[]>([]);
  const [akpUsers, setAkpUsers] = useState<User[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [defaultGuru, setDefaultGuru] = useState({
    guru_masa_masuk: '07:30',
    guru_masa_keluar: '13:45',
    guru_hari_bekerja: ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat'] as string[],
  });
  const [savingDefault, setSavingDefault] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<WorkSchedule | null>(null);
  const [form, setForm] = useState({ ...defaultForm });

  const load = async () => {
    const [schedData, gurus, akps, settingsData] = await Promise.all([
      getWorkSchedules(),
      getAllUsers('guru'),
      getAllUsers('akp'),
      getSettings(),
    ]);
    setSchedules(schedData as WorkSchedule[]);
    setGuruUsers(gurus);
    setAkpUsers(akps);
    if (settingsData) {
      const s = settingsData as Settings;
      setSettings(s);
      setDefaultGuru({
        guru_masa_masuk: s.guru_masa_masuk?.slice(0, 5) || '07:30',
        guru_masa_keluar: s.guru_masa_keluar?.slice(0, 5) || '13:45',
        guru_hari_bekerja: s.guru_hari_bekerja || ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat'],
      });
    }
  };

  useEffect(() => {
    load();
  }, []);

  const guruSchedules = schedules.filter((s) => s.users?.kategori === 'guru');
  const akpSchedules = schedules.filter((s) => s.users?.kategori === 'akp');
  const activeUsers = tab === 'guru' ? guruUsers : akpUsers;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { kategori, ...payload } = form;
    const data = {
      ...payload,
      nama_syif: kategori === 'akp' ? 'Waktu Bekerja' : payload.nama_syif,
      updated_at: new Date().toISOString(),
    };
    if (editing) {
      await supabase.from('work_schedules').update(data).eq('id', editing.id);
    } else {
      await supabase.from('work_schedules').insert(data);
    }
    setShowForm(false);
    setEditing(null);
    setForm({ ...defaultForm, kategori: tab });
    load();
  };

  const handleEdit = (s: WorkSchedule) => {
    const kategori = (s.users?.kategori === 'akp' ? 'akp' : 'guru') as Tab;
    setTab(kategori);
    setEditing(s);
    setForm({
      user_id: s.user_id,
      kategori,
      nama_syif: s.nama_syif,
      masa_masuk: s.masa_masuk?.slice(0, 5) || '07:30',
      masa_keluar: s.masa_keluar?.slice(0, 5) || '13:45',
      waktu_fleksi: s.waktu_fleksi,
      fleksi_minit: s.fleksi_minit,
      hari_bekerja: s.hari_bekerja || [],
      status: s.status,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm('Padam jadual waktu bekerja ini?')) {
      await supabase.from('work_schedules').delete().eq('id', id);
      load();
    }
  };

  const toggleHari = (hari: string, target: 'form' | 'default') => {
    if (target === 'form') {
      setForm((f) => ({
        ...f,
        hari_bekerja: f.hari_bekerja.includes(hari)
          ? f.hari_bekerja.filter((h) => h !== hari)
          : [...f.hari_bekerja, hari],
      }));
    } else {
      setDefaultGuru((f) => ({
        ...f,
        guru_hari_bekerja: f.guru_hari_bekerja.includes(hari)
          ? f.guru_hari_bekerja.filter((h) => h !== hari)
          : [...f.guru_hari_bekerja, hari],
      }));
    }
  };

  const saveDefaultGuru = async () => {
    if (!settings?.id) return;
    setSavingDefault(true);
    await updateSettings(settings.id, {
      guru_masa_masuk: defaultGuru.guru_masa_masuk,
      guru_masa_keluar: defaultGuru.guru_masa_keluar,
      guru_hari_bekerja: defaultGuru.guru_hari_bekerja,
    });
    setSavingDefault(false);
    load();
  };

  const openAddForm = () => {
    setEditing(null);
    setForm({
      ...defaultForm,
      kategori: tab,
      masa_masuk: tab === 'guru' ? defaultGuru.guru_masa_masuk : '07:30',
      masa_keluar: tab === 'guru' ? defaultGuru.guru_masa_keluar : '16:30',
      hari_bekerja: tab === 'guru' ? [...defaultGuru.guru_hari_bekerja] : defaultForm.hari_bekerja,
      nama_syif: tab === 'guru' ? 'Waktu Standard' : 'Waktu Bekerja',
    });
    setShowForm(true);
  };

  return (
    <div>
      <Header title="Waktu Bekerja" subtitle="Jadual waktu bekerja Guru dan AKP" />
      <div className="p-4 lg:p-8 space-y-6">
        <div className="flex gap-2">
          {(['guru', 'akp'] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === t ? 'bg-primary text-white' : 'bg-white border text-gray-600 hover:bg-gray-50'
              }`}
            >
              {KATEGORI_LABELS[t]}
            </button>
          ))}
        </div>

        {tab === 'guru' && (
          <Card className="border-primary/20 bg-primary-50">
            <CardHeader>
              <CardTitle className="text-primary-800 text-base">Waktu Bekerja Lalai Guru</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-primary-700">
                Digunakan sebagai rujukan untuk semua guru. Anda juga boleh tetapkan jadual khusus bagi setiap guru di bawah.
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="text-sm font-medium">Masa Masuk</label>
                  <Input
                    type="time"
                    value={defaultGuru.guru_masa_masuk}
                    onChange={(e) => setDefaultGuru({ ...defaultGuru, guru_masa_masuk: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Masa Keluar</label>
                  <Input
                    type="time"
                    value={defaultGuru.guru_masa_keluar}
                    onChange={(e) => setDefaultGuru({ ...defaultGuru, guru_masa_keluar: e.target.value })}
                  />
                </div>
                <div className="flex items-end">
                  <Button type="button" onClick={saveDefaultGuru} disabled={savingDefault || !settings}>
                    <Save className="h-4 w-4" />
                    {savingDefault ? 'Menyimpan...' : 'Simpan Lalai'}
                  </Button>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Hari Bekerja</label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {HARI_OPTIONS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => toggleHari(h, 'default')}
                      className={`px-3 py-1 rounded-full text-xs font-medium border ${
                        defaultGuru.guru_hari_bekerja.includes(h)
                          ? 'bg-primary text-white border-primary'
                          : 'bg-white text-gray-600'
                      }`}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="flex justify-end">
          <Button size="sm" onClick={openAddForm}>
            <Plus className="h-4 w-4" /> Tambah Jadual {KATEGORI_LABELS[tab]}
          </Button>
        </div>

        {showForm && (
          <Card>
            <CardHeader>
              <CardTitle>
                {editing ? 'Kemaskini Jadual' : `Tambah Jadual Waktu Bekerja ${KATEGORI_LABELS[tab]}`}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="text-sm font-medium">{KATEGORI_LABELS[tab]}</label>
                  <select
                    value={form.user_id}
                    onChange={(e) => setForm({ ...form, user_id: e.target.value })}
                    className="flex h-10 w-full rounded-lg border px-3 text-sm"
                    required
                  >
                    <option value="">Pilih {KATEGORI_LABELS[tab]}</option>
                    {activeUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nama}
                      </option>
                    ))}
                  </select>
                </div>
                {tab === 'guru' && (
                  <div>
                    <label className="text-sm font-medium">Nama Syif</label>
                    <Input
                      value={form.nama_syif}
                      onChange={(e) => setForm({ ...form, nama_syif: e.target.value })}
                      placeholder="Waktu Standard"
                      required
                    />
                  </div>
                )}
                <div>
                  <label className="text-sm font-medium">Masa Masuk</label>
                  <Input
                    type="time"
                    value={form.masa_masuk}
                    onChange={(e) => setForm({ ...form, masa_masuk: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Masa Keluar</label>
                  <Input
                    type="time"
                    value={form.masa_keluar}
                    onChange={(e) => setForm({ ...form, masa_keluar: e.target.value })}
                    required
                  />
                </div>
                <div className="flex items-center gap-3 pt-6">
                  <input
                    type="checkbox"
                    id="fleksi"
                    checked={form.waktu_fleksi}
                    onChange={(e) => setForm({ ...form, waktu_fleksi: e.target.checked })}
                    className="h-4 w-4 rounded"
                  />
                  <label htmlFor="fleksi" className="text-sm font-medium">
                    Waktu Fleksi
                  </label>
                </div>
                {form.waktu_fleksi && (
                  <div>
                    <label className="text-sm font-medium">Fleksi (minit)</label>
                    <Input
                      type="number"
                      value={form.fleksi_minit}
                      onChange={(e) => setForm({ ...form, fleksi_minit: Number(e.target.value) })}
                      min={0}
                    />
                  </div>
                )}
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="text-sm font-medium">Hari Bekerja</label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {HARI_OPTIONS.map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => toggleHari(h, 'form')}
                        className={`px-3 py-1 rounded-full text-xs font-medium border ${
                          form.hari_bekerja.includes(h)
                            ? 'bg-primary text-white border-primary'
                            : 'bg-white text-gray-600'
                        }`}
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
                  <Button type="submit">{editing ? 'Kemaskini' : 'Simpan'}</Button>
                  <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                    Batal
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" /> Jadual Waktu Bekerja {KATEGORI_LABELS[tab]}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ScheduleTable
              rows={tab === 'guru' ? guruSchedules : akpSchedules}
              showSyif={tab === 'guru'}
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
