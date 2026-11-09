'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Plus, Pencil, Trash2, Search } from 'lucide-react';
import { getAllUsers } from '@/lib/api';
import { deleteAdminLeave, getAdminLeaveRecords, saveAdminLeave, updateAdminLeave } from '@/lib/leave-api';
import { formatDate, KATEGORI_LABELS, LEAVE_LABELS } from '@/lib/utils';
import type { LeaveRecord, User } from '@/types';
import { getAdminUser } from '@/lib/auth';

type LeaveJenis = LeaveRecord['jenis'];

const EMPTY_FORM = {
  user_id: '',
  jenis: 'cuti_rehat_khas' as LeaveJenis,
  tarikh_mula: '',
  tarikh_tamat: '',
  sebab: '',
};

export default function LeavePage() {
  const [records, setRecords] = useState<LeaveRecord[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<LeaveRecord | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [leaveScope, setLeaveScope] = useState<('guru' | 'akp' | 'pentadbir')[]>([]);
  const adminUser = getAdminUser();
  const canManageGroupLeave = adminUser?.role === 'system_admin' || adminUser?.role === 'admin';
  const isGroupType = form.jenis === 'cuti_guru_sahaja' || form.jenis === 'cuti_peristiwa_ppd';

  const load = async () => {
    const [data, allUsers] = await Promise.all([getAdminLeaveRecords(), getAllUsers()]);
    setRecords(data.data as LeaveRecord[]);
    setUsers(allUsers);
  };

  useEffect(() => { load(); }, []);

  const filtered = records.filter(r =>
    !search || r.users?.nama?.toLowerCase().includes(search.toLowerCase())
  );
  const displayedRecords = filtered.filter((record, index, list) => {
    if (!record.leave_group_id) return true;
    return list.findIndex(item => item.leave_group_id === record.leave_group_id) === index;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...form,
      status: 'pemakluman' as const,
      ...(isGroupType ? { leave_scope: leaveScope } : {}),
      ...(editing?.leave_group_id ? { leave_group_id: editing.leave_group_id } : {}),
    };
    if (editing) {
      await updateAdminLeave(editing.id, payload);
    } else {
      await saveAdminLeave(payload);
    }
    setShowForm(false);
    setEditing(null);
    setForm(EMPTY_FORM);
    setLeaveScope([]);
    load();
  };

  const handleEdit = (r: LeaveRecord) => {
    setEditing(r);
    setForm({
      user_id: r.user_id,
      jenis: r.jenis,
      tarikh_mula: r.tarikh_mula,
      tarikh_tamat: r.tarikh_tamat,
      sebab: r.sebab || '',
    });
    setLeaveScope(r.leave_scope || []);
    setShowForm(true);
  };

  const handleDelete = async (id: string, leaveGroupId?: string | null) => {
    if (confirm('Padam pemakluman ini?')) {
      await deleteAdminLeave(id, leaveGroupId);
      load();
    }
  };

  return (
    <div>
      <Header title="Cuti & Tugas Rasmi" subtitle="Senarai pemakluman cuti dan urusan rasmi guru/AKP" />
      <div className="p-4 lg:p-8 space-y-6">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="relative flex-1 max-w-sm min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input placeholder="Cari nama..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
          </div>
          <Button size="sm" onClick={() => { setEditing(null); setForm(EMPTY_FORM); setLeaveScope([]); setShowForm(true); }}>
            <Plus className="h-4 w-4" /> Tambah Pemakluman
          </Button>
        </div>

        {showForm && (
          <Card>
            <CardHeader><CardTitle>{editing ? 'Kemaskini Pemakluman' : 'Tambah Pemakluman'}</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {!isGroupType && (
                  <div>
                    <label className="text-sm font-medium">Pegawai</label>
                    <select value={form.user_id} onChange={e => setForm({ ...form, user_id: e.target.value })} className="flex h-10 w-full rounded-lg border px-3 text-sm" required>
                      <option value="">Pilih pegawai</option>
                      {users.map(u => <option key={u.id} value={u.id}>{u.nama} ({KATEGORI_LABELS[u.kategori]})</option>)}
                    </select>
                  </div>
                )}
                <div>
                  <label className="text-sm font-medium">Jenis</label>
                  <select value={form.jenis} onChange={e => {
                    const jenis = e.target.value as LeaveJenis;
                    setForm({ ...form, jenis });
                    if (jenis === 'cuti_guru_sahaja') setLeaveScope(['guru']);
                    else if (jenis === 'cuti_peristiwa_ppd') setLeaveScope(['guru', 'akp', 'pentadbir']);
                  }} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                    {Object.entries(LEAVE_LABELS).map(([k, v]) => {
                      const isGroupOption = k === 'cuti_guru_sahaja' || k === 'cuti_peristiwa_ppd';
                      return (!isGroupOption || canManageGroupLeave) ? <option key={k} value={k}>{v}</option> : null;
                    })}
                  </select>
                </div>
                {isGroupType && (
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="text-sm font-medium">Kumpulan terlibat</label>
                    <div className="mt-2 flex flex-wrap gap-4">
                        {([
                          ['guru', 'Guru'],
                          ['akp', 'AKP'],
                          ['pentadbir', 'Pengetua/Guru Besar'],
                        ] as const).map(([value, label]) => (
                          <label key={value} className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={leaveScope.includes(value)}
                              onChange={e => setLeaveScope(current => e.target.checked
                                ? [...current, value]
                                : current.filter(item => item !== value))}
                            />
                            {label}
                          </label>
                        ))}
                    </div>
                  </div>
                )}
                <div><label className="text-sm font-medium">Tarikh Mula</label><Input type="date" value={form.tarikh_mula} onChange={e => setForm({ ...form, tarikh_mula: e.target.value })} required /></div>
                <div><label className="text-sm font-medium">Tarikh Tamat</label><Input type="date" value={form.tarikh_tamat} onChange={e => setForm({ ...form, tarikh_tamat: e.target.value })} required /></div>
                <div className="sm:col-span-2 lg:col-span-3"><label className="text-sm font-medium">Catatan</label><Input value={form.sebab} onChange={e => setForm({ ...form, sebab: e.target.value })} placeholder="Butiran tambahan (pilihan)" /></div>
                <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
                  <Button type="submit">{editing ? 'Kemaskini' : 'Simpan'}</Button>
                  <Button type="button" variant="outline" onClick={() => { setShowForm(false); setLeaveScope([]); }}>Batal</Button>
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
                    <th className="pb-3 font-medium">Catatan</th>
                    <th className="pb-3 font-medium">Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedRecords.length === 0 ? (
                    <tr><td colSpan={6} className="py-8 text-center text-gray-400">Tiada pemakluman</td></tr>
                  ) : displayedRecords.map(r => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="py-3 font-medium">{r.leave_group_id ? `${LEAVE_LABELS[r.jenis]} berkumpulan` : (r.users?.nama || '-')}</td>
                      <td className="py-3"><Badge variant="info">{r.leave_scope?.map(scope => scope === 'pentadbir' ? 'Pengetua/Guru Besar' : scope.toUpperCase()).join(', ') || KATEGORI_LABELS[r.users?.kategori || ''] || '-'}</Badge></td>
                      <td className="py-3">{LEAVE_LABELS[r.jenis]}</td>
                      <td className="py-3">{formatDate(r.tarikh_mula)} — {formatDate(r.tarikh_tamat)}</td>
                      <td className="py-3 max-w-[240px] truncate" title={r.sebab || ''}>{r.sebab || '-'}</td>
                      <td className="py-3">
                        <div className="flex gap-1">
                          <Button variant="ghost" size="sm" onClick={() => handleEdit(r)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="sm" onClick={() => handleDelete(r.id, r.leave_group_id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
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
