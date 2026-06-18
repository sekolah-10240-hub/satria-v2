'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Plus, Pencil, Trash2, Search } from 'lucide-react';
import { getLeaveRecords, getAllUsers } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { formatDate, KATEGORI_LABELS, LEAVE_LABELS } from '@/lib/utils';
import type { LeaveRecord, User } from '@/types';

type LeaveJenis = LeaveRecord['jenis'];
type LeaveTab = 'menunggu' | 'diluluskan' | 'ditolak' | 'semua';

export default function LeavePage() {
  const [records, setRecords] = useState<LeaveRecord[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<LeaveTab>('menunggu');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<LeaveRecord | null>(null);
  const [form, setForm] = useState<{
    user_id: string; jenis: LeaveJenis; tarikh_mula: string;
    tarikh_tamat: string; sebab: string; status: LeaveRecord['status'];
  }>({
    user_id: '', jenis: 'cuti_rehat_khas',
    tarikh_mula: '', tarikh_tamat: '', sebab: '', status: 'diluluskan',
  });

  const load = async () => {
    const [data, allUsers] = await Promise.all([getLeaveRecords(), getAllUsers()]);
    setRecords(data as LeaveRecord[]);
    setUsers(allUsers);
  };

  useEffect(() => { load(); }, []);

  const filtered = records.filter(r => {
    const matchSearch = !search || r.users?.nama?.toLowerCase().includes(search.toLowerCase());
    const matchTab = tab === 'semua' || r.status === tab;
    return matchSearch && matchTab;
  });

  const tabCounts = {
    menunggu: records.filter(r => r.status === 'menunggu').length,
    diluluskan: records.filter(r => r.status === 'diluluskan').length,
    ditolak: records.filter(r => r.status === 'ditolak').length,
    semua: records.length,
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      await supabase.from('leave_records').update(form).eq('id', editing.id);
    } else {
      await supabase.from('leave_records').insert(form);
    }
    setShowForm(false);
    setEditing(null);
    setForm({ user_id: '', jenis: 'cuti_rehat_khas', tarikh_mula: '', tarikh_tamat: '', sebab: '', status: 'diluluskan' });
    load();
  };

  const handleEdit = (r: LeaveRecord) => {
    setEditing(r);
    setForm({
      user_id: r.user_id, jenis: r.jenis,
      tarikh_mula: r.tarikh_mula, tarikh_tamat: r.tarikh_tamat,
      sebab: r.sebab || '', status: r.status,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm('Padam rekod cuti/tugas rasmi ini?')) {
      await supabase.from('leave_records').delete().eq('id', id);
      load();
    }
  };

  const updateStatus = async (id: string, status: LeaveRecord['status']) => {
    await supabase.from('leave_records').update({ status }).eq('id', id);
    load();
  };

  return (
    <div>
      <Header title="Cuti & Tugas Rasmi" subtitle="Pengurusan cuti dan urusan rasmi" />
      <div className="p-4 lg:p-8 space-y-6">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex gap-3 flex-1 flex-wrap">
            <div className="relative flex-1 max-w-sm min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input placeholder="Cari nama..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
            </div>
            <div className="flex gap-1 rounded-lg border bg-white p-1">
              {([
                ['menunggu', 'Menunggu'],
                ['diluluskan', 'Diluluskan'],
                ['ditolak', 'Ditolak'],
                ['semua', 'Semua'],
              ] as [LeaveTab, string][]).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    tab === key ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {label}
                  {tabCounts[key] > 0 && (
                    <span className={`ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                      tab === key ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {tabCounts[key]}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
          <Button size="sm" onClick={() => { setEditing(null); setShowForm(true); }}><Plus className="h-4 w-4" /> Tambah Rekod</Button>
        </div>

        {showForm && (
          <Card>
            <CardHeader><CardTitle>{editing ? 'Kemaskini Rekod' : 'Tambah Cuti / Tugas Rasmi'}</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="text-sm font-medium">Pegawai</label>
                  <select value={form.user_id} onChange={e => setForm({ ...form, user_id: e.target.value })} className="flex h-10 w-full rounded-lg border px-3 text-sm" required>
                    <option value="">Pilih pegawai</option>
                    {users.map(u => <option key={u.id} value={u.id}>{u.nama} ({KATEGORI_LABELS[u.kategori]})</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Jenis</label>
                  <select value={form.jenis} onChange={e => setForm({ ...form, jenis: e.target.value as LeaveJenis })} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                    {Object.entries(LEAVE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Status</label>
                  <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value as typeof form.status })} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                    <option value="menunggu">Menunggu</option>
                    <option value="diluluskan">Diluluskan</option>
                    <option value="ditolak">Ditolak</option>
                  </select>
                </div>
                <div><label className="text-sm font-medium">Tarikh Mula</label><Input type="date" value={form.tarikh_mula} onChange={e => setForm({ ...form, tarikh_mula: e.target.value })} required /></div>
                <div><label className="text-sm font-medium">Tarikh Tamat</label><Input type="date" value={form.tarikh_tamat} onChange={e => setForm({ ...form, tarikh_tamat: e.target.value })} required /></div>
                <div className="sm:col-span-2 lg:col-span-3"><label className="text-sm font-medium">Sebab / Catatan</label><Input value={form.sebab} onChange={e => setForm({ ...form, sebab: e.target.value })} /></div>
                <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
                  <Button type="submit">{editing ? 'Kemaskini' : 'Simpan'}</Button>
                  <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Batal</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent className="pt-6">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-gray-500">
                    <th className="pb-3 font-medium">Nama</th>
                    <th className="pb-3 font-medium">Kategori</th>
                    <th className="pb-3 font-medium">Jenis</th>
                    <th className="pb-3 font-medium">Tarikh</th>
                    <th className="pb-3 font-medium">Sebab</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr><td colSpan={7} className="py-8 text-center text-gray-400">Tiada rekod</td></tr>
                  ) : filtered.map(r => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="py-3 font-medium">{r.users?.nama || '-'}</td>
                      <td className="py-3"><Badge variant="info">{KATEGORI_LABELS[r.users?.kategori || ''] || '-'}</Badge></td>
                      <td className="py-3">{LEAVE_LABELS[r.jenis]}</td>
                      <td className="py-3">{formatDate(r.tarikh_mula)} — {formatDate(r.tarikh_tamat)}</td>
                      <td className="py-3 max-w-[200px] truncate">{r.sebab || '-'}</td>
                      <td className="py-3">
                        <Badge variant={r.status === 'diluluskan' ? 'success' : r.status === 'menunggu' ? 'warning' : 'danger'}>
                          {r.status === 'diluluskan' ? 'Diluluskan' : r.status === 'menunggu' ? 'Menunggu' : 'Ditolak'}
                        </Badge>
                      </td>
                      <td className="py-3">
                        <div className="flex gap-1">
                          {r.status === 'menunggu' && (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => updateStatus(r.id, 'diluluskan')}>✓</Button>
                              <Button variant="ghost" size="sm" onClick={() => updateStatus(r.id, 'ditolak')}>✗</Button>
                            </>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => handleEdit(r)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="sm" onClick={() => handleDelete(r.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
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
