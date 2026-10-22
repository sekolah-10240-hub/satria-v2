'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Plus, Search, Download, Upload, Pencil, Archive, RotateCcw, Trash2 } from 'lucide-react';
import { getAllUsers, getArchivedUsers, createUser, updateUser, archiveUser, restoreUser, deleteUser } from '@/lib/api';
import { adminRequest } from '@/lib/account-requests-api';
import { getAdminUser } from '@/lib/auth';
import { formatIC, formatDateTime, getInitials, KATEGORI_LABELS, STATUS_LABELS } from '@/lib/utils';
import type { User, UserKategori } from '@/types';
import * as XLSX from 'xlsx';
import { useRouter } from 'next/navigation';

type Tab = 'aktif' | 'arkib';

export default function UsersPage() {
  const router = useRouter();
  const readOnlySchoolAdmin = getAdminUser()?.role === 'admin_school';
  const [users, setUsers] = useState<User[]>([]);
  const [schoolNames, setSchoolNames] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState<Tab>('aktif');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<User | null>(null);
  const [sebabArkib, setSebabArkib] = useState('');
  const [importing, setImporting] = useState(false);
  const [form, setForm] = useState<{
    nama: string; no_kp: string; jawatan: string; kategori: UserKategori;
    bahagian: string; telefon: string; emel: string; role: User['role']; status: User['status'];
    biometric_exemption: boolean;
  }>({
    nama: '', no_kp: '', jawatan: '', kategori: 'guru',
    bahagian: '', telefon: '', emel: '', role: 'guru', status: 'aktif', biometric_exemption: false,
  });

  const load = async () => {
    setLoadError('');
    try {
      const data = tab === 'arkib' ? await getArchivedUsers() : await getAllUsers();
      setUsers(data);
      try {
        const directory = await adminRequest<{ data: { id: string; name: string }[] }>('/api/admin/users?type=school-directory');
        setSchoolNames(Object.fromEntries(directory.data.map(school => [school.id, school.name])));
      } catch (error) {
        console.error('Nama sekolah gagal dimuat:', error);
        setSchoolNames({});
      }
    } catch (error) {
      setUsers([]);
      setLoadError(error instanceof Error ? error.message : 'Gagal mendapatkan data pengguna.');
    }
  };

  useEffect(() => { load(); }, [tab]);

  const filtered = users.filter(u => {
    const matchSearch = !search || u.nama.toLowerCase().includes(search.toLowerCase()) || u.no_kp.includes(search);
    const matchFilter = !filter || u.kategori === filter;
    return matchSearch && matchFilter;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      const { error } = await updateUser(editing.id, form);
      if (error) { alert(`Kemaskini gagal: ${error.message}`); return; }
    } else {
      const { error } = await createUser({ ...form, no_kp: form.no_kp.replace(/\D/g, '') });
      if (error) { alert(error.message); return; }
    }
    setShowForm(false);
    setEditing(null);
    setForm({ nama: '', no_kp: '', jawatan: '', kategori: 'guru', bahagian: '', telefon: '', emel: '', role: 'guru', status: 'aktif', biometric_exemption: false });
    load();
  };

  const handleEdit = (u: User) => {
    setEditing(u);
    setForm({
      nama: u.nama, no_kp: u.no_kp, jawatan: u.jawatan || '', kategori: u.kategori,
      bahagian: u.bahagian || '', telefon: u.telefon || '', emel: u.emel || '',
      role: u.role, status: u.status, biometric_exemption: u.biometric_exemption || false,
    });
    setShowForm(true);
  };

  const handleArchive = async () => {
    if (!archiveTarget || !sebabArkib.trim()) return;
    const { error } = await archiveUser(archiveTarget.id, sebabArkib.trim());
    if (error) {
      alert(`Arkib gagal: ${error.message}`);
      return;
    }
    setArchiveTarget(null);
    setSebabArkib('');
    load();
  };

  const handleRestore = async (u: User) => {
    if (!confirm(`Pulihkan ${u.nama} ke senarai aktif?`)) return;
    const { error } = await restoreUser(u.id);
    if (error) alert(`Pulih gagal: ${error.message}`);
    else load();
  };

  const handleDelete = async (u: User) => {
    if (!confirm(`Padam ${u.nama} secara kekal? Tindakan ini tidak boleh diundur.`)) return;
    if (!confirm(`Anda pasti mahu memadam ${u.nama} secara kekal? Semua data akan hilang.`)) return;
    const { error } = await deleteUser(u.id);
    if (error) alert(`Padam gagal: ${error.message}`);
    else load();
  };

  const toggleStatus = async (u: User) => {
    if (u.status === 'arkib') return;
    await updateUser(u.id, { status: u.status === 'aktif' ? 'tidak_aktif' : 'aktif' });
    load();
  };

  const statusBadge = (u: User) => {
    if (u.status === 'aktif') return <Badge variant="success">{STATUS_LABELS.aktif}</Badge>;
    if (u.status === 'arkib') return <Badge variant="muted">{STATUS_LABELS.arkib}</Badge>;
    return <Badge variant="muted">{STATUS_LABELS.tidak_aktif}</Badge>;
  };

  const handleExport = () => {
    const exportData = filtered.map(u => ({
      Nama: u.nama,
      'No KP': u.no_kp,
      Jawatan: u.jawatan || '',
      Kategori: KATEGORI_LABELS[u.kategori],
      Bahagian: u.bahagian || '',
      Sekolah: schoolNames[u.school_id || ''] || '-',
      Telefon: u.telefon || '',
      Emel: u.emel || '',
      Status: STATUS_LABELS[u.status],
      Role: u.role,
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Pengguna');
    XLSX.writeFile(wb, `senarai-pengguna-${tab}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleImport = () => {
    router.push('/import');
  };

  return (
    <div>
      <Header title="Pengurusan Pengguna" subtitle="Guru, AKP dan Pentadbir" />
      <div className="p-4 lg:p-8 space-y-6">
        <div className="flex gap-2 border-b">
          <button
            type="button"
            onClick={() => setTab('aktif')}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${tab === 'aktif' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
          >
            Aktif
          </button>
          <button
            type="button"
            onClick={() => setTab('arkib')}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${tab === 'arkib' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
          >
            Arkib
          </button>
        </div>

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
          {tab === 'aktif' && !readOnlySchoolAdmin && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={handleImport} disabled={importing}><Upload className="h-4 w-4" /> Import</Button>
              <Button variant="outline" size="sm" onClick={handleExport}><Download className="h-4 w-4" /> Eksport</Button>
              <Button size="sm" onClick={() => { setEditing(null); setShowForm(true); }}><Plus className="h-4 w-4" /> Tambah</Button>
            </div>
          )}
        </div>

        {showForm && tab === 'aktif' && (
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
                  <div className="flex items-center gap-2">
                    <input type="checkbox" id="biometric_exemption" checked={form.biometric_exemption} onChange={e => setForm({ ...form, biometric_exemption: e.target.checked })} />
                    <label htmlFor="biometric_exemption" className="text-sm font-medium">Exempt Biometrik</label>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" id="school_admin_role" checked={form.role === 'admin_school'} onChange={e => setForm({ ...form, role: e.target.checked ? 'admin_school' : (form.role === 'admin_school' ? 'guru' : form.role) })} />
                    <label htmlFor="school_admin_role" className="text-sm font-medium">Pentadbir Sekolah</label>
                  </div>
                  <p className="text-xs text-gray-500 sm:col-span-2 lg:col-span-3">Akses terhad kepada pengguna, permohonan akaun, kehadiran, waktu bekerja, GPS/lokasi, cuti dan tugas rasmi serta peranti sekolah ini.</p>
                  <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
                    <Button type="submit">{editing ? 'Kemaskini' : 'Simpan'}</Button>
                    <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Batal</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
        )}

        {archiveTarget && (
          <Card className="border-amber-200 bg-amber-50">
            <CardContent className="pt-6 space-y-4">
              <p className="text-sm font-medium">
                Arkib <strong>{archiveTarget.nama}</strong>? Rekod kehadiran dan cuti kekal. Pengguna tidak boleh log masuk.
              </p>
              <div>
                <label className="text-sm font-medium">Sebab arkib</label>
                <Input
                  value={sebabArkib}
                  onChange={e => setSebabArkib(e.target.value)}
                  placeholder="Contoh: Berpindah sekolah, bersara..."
                  required
                />
              </div>
              <div className="flex gap-2">
                <Button variant="destructive" onClick={handleArchive} disabled={!sebabArkib.trim()}>
                  <Archive className="h-4 w-4" /> Sahkan Arkib
                </Button>
                <Button variant="outline" onClick={() => { setArchiveTarget(null); setSebabArkib(''); }}>Batal</Button>
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent className="pt-6">
            {loadError && <p role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-700">Data pengguna gagal dimuat: {loadError}</p>}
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
                    {tab === 'arkib' && <th className="pb-3 font-medium">Arkib Pada</th>}
                    {tab === 'arkib' && <th className="pb-3 font-medium">Sebab</th>}
                    {!readOnlySchoolAdmin && <th className="pb-3 font-medium">Tindakan</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr><td colSpan={readOnlySchoolAdmin ? (tab === 'arkib' ? 8 : 6) : (tab === 'arkib' ? 9 : 7)} className="py-8 text-center text-gray-400">
                      {loadError ? 'Data tidak dapat dimuatkan.' : tab === 'arkib' ? 'Tiada pengguna diarkib' : 'Tiada pengguna'}
                    </td></tr>
                  ) : filtered.map(u => (
                    <tr key={u.id} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary">{getInitials(u.nama)}</div>
                          <div>
                            <div>{u.nama}</div>
                            <div className="text-xs text-gray-500">{schoolNames[u.school_id || ''] || (u.school_id ? 'Nama sekolah tidak ditemui' : 'Belum dipautkan kepada sekolah')}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3">{formatIC(u.no_kp)}</td>
                      <td className="py-3">{u.jawatan || '-'}</td>
                      <td className="py-3"><Badge variant="info">{KATEGORI_LABELS[u.kategori]}</Badge></td>
                      <td className="py-3">{u.bahagian || '-'}</td>
                      <td className="py-3">{statusBadge(u)}</td>
                      {tab === 'arkib' && <td className="py-3 text-gray-500">{u.arkib_pada ? formatDateTime(u.arkib_pada) : '-'}</td>}
                      {tab === 'arkib' && <td className="py-3 text-gray-600 max-w-[200px] truncate" title={u.sebab_arkib || ''}>{u.sebab_arkib || '-'}</td>}
                      {!readOnlySchoolAdmin && <td className="py-3">
                        <div className="flex gap-1">
                          {tab === 'aktif' && (
                            <>
                              {!['admin', 'school_admin', 'super_admin'].includes(u.role) && <Button variant="ghost" size="sm" onClick={() => handleEdit(u)}><Pencil className="h-4 w-4" /></Button>}
                              {u.role !== 'admin' && (
                                <Button variant="ghost" size="sm" onClick={() => toggleStatus(u)} title={u.status === 'aktif' ? 'Nyahaktif' : 'Aktifkan'}>
                                  {u.status === 'aktif' ? '🔒' : '🔓'}
                                </Button>
                              )}
                              {u.role !== 'admin' && (
                                <Button variant="ghost" size="sm" onClick={() => setArchiveTarget(u)} title="Arkib">
                                  <Archive className="h-4 w-4 text-amber-600" />
                                </Button>
                              )}
                            </>
                          )}
                          {tab === 'arkib' && u.role !== 'admin' && (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => handleRestore(u)} title="Pulihkan">
                                <RotateCcw className="h-4 w-4 text-green-600" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => handleDelete(u)} title="Padam Kekal">
                                <Trash2 className="h-4 w-4 text-red-600" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>}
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
