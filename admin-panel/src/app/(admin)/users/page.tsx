'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Plus, Search, Download, Upload, Pencil, Trash2 } from 'lucide-react';
import { getAllUsers, createUser, updateUser, deleteUser } from '@/lib/api';
import { formatIC, getInitials, KATEGORI_LABELS } from '@/lib/utils';
import type { User, UserKategori } from '@/types';

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState<{
    nama: string; no_kp: string; jawatan: string; kategori: UserKategori;
    bahagian: string; telefon: string; emel: string; role: User['role']; status: User['status'];
  }>({
    nama: '', no_kp: '', jawatan: '', kategori: 'guru',
    bahagian: '', telefon: '', emel: '', role: 'guru', status: 'aktif',
  });

  const load = async () => {
    const data = await getAllUsers();
    setUsers(data);
  };

  useEffect(() => { load(); }, []);

  const filtered = users.filter(u => {
    const matchSearch = !search || u.nama.toLowerCase().includes(search.toLowerCase()) || u.no_kp.includes(search);
    const matchFilter = !filter || u.kategori === filter;
    return matchSearch && matchFilter;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      await updateUser(editing.id, form);
    } else {
      await createUser({ ...form, no_kp: form.no_kp.replace(/\D/g, '') });
    }
    setShowForm(false);
    setEditing(null);
    setForm({ nama: '', no_kp: '', jawatan: '', kategori: 'guru', bahagian: '', telefon: '', emel: '', role: 'guru', status: 'aktif' });
    load();
  };

  const handleEdit = (u: User) => {
    setEditing(u);
    setForm({
      nama: u.nama, no_kp: u.no_kp, jawatan: u.jawatan || '', kategori: u.kategori,
      bahagian: u.bahagian || '', telefon: u.telefon || '', emel: u.emel || '',
      role: u.role, status: u.status,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm('Padam pengguna ini?')) { await deleteUser(id); load(); }
  };

  const toggleStatus = async (u: User) => {
    await updateUser(u.id, { status: u.status === 'aktif' ? 'tidak_aktif' : 'aktif' });
    load();
  };

  return (
    <div>
      <Header title="Pengurusan Pengguna" subtitle="Guru, AKP dan Pentadbir" />
      <div className="p-4 lg:p-8 space-y-6">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex gap-3 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input placeholder="Cari nama atau No KP..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
            </div>
            <select value={filter} onChange={e => setFilter(e.target.value)} className="h-10 rounded-lg border px-3 text-sm">
              <option value="">Semua Kategori</option>
              <option value="guru">Guru</option>
              <option value="akp">AKP</option>
              <option value="pentadbir">Pentadbir</option>
            </select>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm"><Upload className="h-4 w-4" /> Import</Button>
            <Button variant="outline" size="sm"><Download className="h-4 w-4" /> Eksport</Button>
            <Button size="sm" onClick={() => { setEditing(null); setShowForm(true); }}><Plus className="h-4 w-4" /> Tambah</Button>
          </div>
        </div>

        {showForm && (
          <Card>
            <CardContent className="pt-6">
              <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div><label className="text-sm font-medium">Nama Penuh</label><Input value={form.nama} onChange={e => setForm({ ...form, nama: e.target.value })} required /></div>
                <div><label className="text-sm font-medium">No KP</label><Input value={form.no_kp} onChange={e => setForm({ ...form, no_kp: e.target.value })} required disabled={!!editing} /></div>
                <div><label className="text-sm font-medium">Jawatan</label><Input value={form.jawatan} onChange={e => setForm({ ...form, jawatan: e.target.value })} /></div>
                <div><label className="text-sm font-medium">Kategori</label>
                  <select value={form.kategori} onChange={e => setForm({ ...form, kategori: e.target.value as UserKategori })} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                    <option value="guru">Guru</option><option value="akp">AKP</option><option value="pentadbir">Pentadbir</option>
                  </select>
                </div>
                <div><label className="text-sm font-medium">Bahagian/Unit</label><Input value={form.bahagian} onChange={e => setForm({ ...form, bahagian: e.target.value })} /></div>
                <div><label className="text-sm font-medium">Telefon</label><Input value={form.telefon} onChange={e => setForm({ ...form, telefon: e.target.value })} /></div>
                <div><label className="text-sm font-medium">Emel</label><Input type="email" value={form.emel} onChange={e => setForm({ ...form, emel: e.target.value })} /></div>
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
                    <th className="pb-3 font-medium">No KP</th>
                    <th className="pb-3 font-medium">Jawatan</th>
                    <th className="pb-3 font-medium">Kategori</th>
                    <th className="pb-3 font-medium">Bahagian</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(u => (
                    <tr key={u.id} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary">{getInitials(u.nama)}</div>
                          {u.nama}
                        </div>
                      </td>
                      <td className="py-3">{formatIC(u.no_kp)}</td>
                      <td className="py-3">{u.jawatan || '-'}</td>
                      <td className="py-3"><Badge variant="info">{KATEGORI_LABELS[u.kategori]}</Badge></td>
                      <td className="py-3">{u.bahagian || '-'}</td>
                      <td className="py-3"><Badge variant={u.status === 'aktif' ? 'success' : 'muted'}>{u.status === 'aktif' ? 'Aktif' : 'Tidak Aktif'}</Badge></td>
                      <td className="py-3">
                        <div className="flex gap-1">
                          <Button variant="ghost" size="sm" onClick={() => handleEdit(u)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="sm" onClick={() => toggleStatus(u)}>{u.status === 'aktif' ? '🔒' : '🔓'}</Button>
                          {u.role !== 'admin' && <Button variant="ghost" size="sm" onClick={() => handleDelete(u.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>}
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
