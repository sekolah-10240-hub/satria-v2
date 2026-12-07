'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Plus, Search, Download, Upload, Pencil, Archive, RotateCcw, Trash2 } from 'lucide-react';
import { getAllUsers, getArchivedUsers, createUser, updateUser, archiveUser, restoreUser, deleteUser } from '@/lib/api';
import { formatIC, formatDateTime, getInitials, KATEGORI_LABELS, STATUS_LABELS } from '@/lib/utils';
import type { User, UserKategori } from '@/types';
import * as XLSX from 'xlsx';
import { useRouter } from 'next/navigation';
import { getAdminUser, isRestrictedSchoolAdminUser } from '@/lib/auth';

type Tab = 'aktif' | 'arkib';

export default function UsersPage() {
  const router = useRouter();
  const currentAdmin = getAdminUser();
  const isSchoolAdmin = isRestrictedSchoolAdminUser(currentAdmin);
  const [users, setUsers] = useState<User[]>([]);
  const [tab, setTab] = useState<Tab>('aktif');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<User | null>(null);
  const [sebabArkib, setSebabArkib] = useState('');
  const [importing, setImporting] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState<{
    nama: string; no_kp: string; jawatan: string; kategori: UserKategori;
    bahagian: string; telefon: string; emel: string; role: User['role']; status: User['status'];
    biometric_exemption: boolean;
    school_admin_access: boolean;
    flexible_workday: boolean;
    required_work_hours: 8 | 9;
  }>({
    nama: '', no_kp: '', jawatan: '', kategori: 'guru',
    bahagian: '', telefon: '', emel: '', role: 'guru', status: 'aktif', biometric_exemption: false, school_admin_access: false,
    flexible_workday: false, required_work_hours: 8,
  });

  const load = async () => {
    const data = tab === 'arkib' ? await getArchivedUsers() : await getAllUsers();
    setUsers(data);
  };

  const loadWithFeedback = async () => {
    setLoadError('');
    try {
      await load();
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Senarai pengguna gagal dimuatkan.');
    }
  };

  useEffect(() => { loadWithFeedback(); }, [tab]);

  const filtered = users.filter(u => {
    if (isSchoolAdmin && u.role === 'admin') return false;
    const matchSearch = !search || u.nama.toLowerCase().includes(search.toLowerCase()) || u.no_kp.includes(search);
    const matchFilter = !filter || (filter === 'pentadbir' ? (u.kategori === 'pentadbir' || u.school_admin_access === true) : u.kategori === filter);
    return matchSearch && matchFilter;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    if (isSchoolAdmin) return;
    e.preventDefault();

    const result = editing
      ? await updateUser(editing.id, {
        nama: form.nama,
        jawatan: form.jawatan,
        kategori: form.kategori,
        bahagian: form.bahagian,
        telefon: form.telefon,
        emel: form.emel,
        status: form.status,
        biometric_exemption: form.biometric_exemption,
        school_admin_access: form.school_admin_access,
        flexible_workday: form.flexible_workday,
        required_work_hours: form.required_work_hours,
      })
      : await createUser({
        ...form,
        flexible_workday: form.kategori !== 'pentadbir' && form.flexible_workday,
        no_kp: form.no_kp.replace(/\D/g, ''),
      });

    if (result.error) {
      alert(`Kemaskini pengguna gagal: ${result.error.message}`);
      return;
    }

      if (editing) {
      }

    setShowForm(false);
    setEditing(null);
    setForm({ nama: '', no_kp: '', jawatan: '', kategori: 'guru', bahagian: '', telefon: '', emel: '', role: 'guru', status: 'aktif', biometric_exemption: false, school_admin_access: false, flexible_workday: false, required_work_hours: 8 });
    loadWithFeedback();
  };

  const handleEdit = (u: User) => {
    setEditing(u);
    setForm({
      nama: u.nama, no_kp: u.no_kp, jawatan: u.jawatan || '', kategori: u.kategori,
      bahagian: u.bahagian || '', telefon: u.telefon || '', emel: u.emel || '',
      role: u.role, status: u.status, biometric_exemption: u.biometric_exemption || false,
      school_admin_access: u.school_admin_access || false,
      flexible_workday: u.flexible_workday || false,
      required_work_hours: u.required_work_hours === 9 ? 9 : 8,
    });
    setShowForm(true);
  };

  const handleArchive = async () => {
    if (isSchoolAdmin) return;
    if (!archiveTarget || !sebabArkib.trim()) return;
    const { error } = await archiveUser(archiveTarget.id, sebabArkib.trim());
    if (error) {
      alert(`Arkib gagal: ${error.message}`);
      return;
    }
    setArchiveTarget(null);
    setSebabArkib('');
    loadWithFeedback();
  };

  const handleRestore = async (u: User) => {
    if (isSchoolAdmin) return;
    if (!confirm(`Pulihkan ${u.nama} ke senarai aktif?`)) return;
    const { error } = await restoreUser(u.id);
    if (error) alert(`Pulih gagal: ${error.message}`);
    else loadWithFeedback();
  };

  const handleDelete = async (u: User) => {
    if (isSchoolAdmin) return;
    if (!confirm(`Padam ${u.nama} secara kekal? Tindakan ini tidak boleh diundur.`)) return;
    if (!confirm(`Anda pasti mahu memadam ${u.nama} secara kekal? Semua data akan hilang.`)) return;
    const { error } = await deleteUser(u.id);
    if (error) alert(`Padam gagal: ${error.message}`);
    else loadWithFeedback();
  };

  const toggleStatus = async (u: User) => {
    if (isSchoolAdmin) return;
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
    if (isSchoolAdmin) return;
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
          {tab === 'aktif' && (
            <div className="flex gap-2">
              {!isSchoolAdmin && <Button variant="outline" size="sm" onClick={handleImport} disabled={importing}><Upload className="h-4 w-4" /> Import</Button>}
              <Button variant="outline" size="sm" onClick={handleExport}><Download className="h-4 w-4" /> Eksport</Button>
              {!isSchoolAdmin && <Button size="sm" onClick={() => { setEditing(null); setShowForm(true); }}><Plus className="h-4 w-4" /> Tambah</Button>}
            </div>
          )}
        </div>

        {loadError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <span>Senarai pengguna gagal dimuatkan: {loadError}</span>
            <Button type="button" variant="outline" size="sm" onClick={loadWithFeedback}>Cuba semula</Button>
          </div>
        )}

        {!isSchoolAdmin && showForm && tab === 'aktif' && (
          <Card>
            <CardContent className="pt-6">
              <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div><label className="text-sm font-medium">Nama Penuh</label><Input value={form.nama} onChange={e => setForm({ ...form, nama: e.target.value })} required /></div>
                  <div><label className="text-sm font-medium">No KP</label><Input value={form.no_kp} onChange={e => setForm({ ...form, no_kp: e.target.value })} required disabled={!!editing} /></div>
                  <div><label className="text-sm font-medium">Jawatan</label><Input value={form.jawatan} onChange={e => setForm({ ...form, jawatan: e.target.value })} /></div>
                  <div><label className="text-sm font-medium">Kategori</label>
                    <select value={form.kategori} onChange={e => {
                      const kategori = e.target.value as UserKategori;
                      setForm({ ...form, kategori, flexible_workday: kategori === 'pentadbir' ? false : form.flexible_workday });
                    }} className="flex h-10 w-full rounded-lg border px-3 text-sm">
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
                    <input type="checkbox" id="school_admin_access" checked={form.school_admin_access} onChange={e => setForm({ ...form, school_admin_access: e.target.checked })} />
                    <label htmlFor="school_admin_access" className="text-sm font-medium">Pentadbir Sekolah</label>
                  </div>
                  {form.kategori !== 'pentadbir' && (
                    <>
                      <div className="flex items-center gap-2">
                        <input type="checkbox" id="flexible_workday" checked={form.flexible_workday} onChange={e => setForm({ ...form, flexible_workday: e.target.checked })} />
                        <label htmlFor="flexible_workday" className="text-sm font-medium">Pekerja waktu fleksibel</label>
                      </div>
                      {form.flexible_workday && (
                        <div>
                          <label htmlFor="required_work_hours" className="text-sm font-medium">Tempoh kerja harian</label>
                          <select id="required_work_hours" value={form.required_work_hours} onChange={e => setForm({ ...form, required_work_hours: Number(e.target.value) as 8 | 9 })} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                            <option value={8}>8 jam</option>
                            <option value={9}>9 jam</option>
                          </select>
                        </div>
                      )}
                    </>
                  )}
                  <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
                    <Button type="submit">{editing ? 'Kemaskini' : 'Simpan'}</Button>
                    <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Batal</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
        )}

        {!isSchoolAdmin && archiveTarget && (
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
                    {!isSchoolAdmin && <th className="pb-3 font-medium">Tindakan</th>}
                  </tr>
                </thead>
                <tbody>
                  {loadError ? (
                    <tr><td colSpan={tab === 'arkib' ? 9 : 7} className="py-8 text-center text-red-600">Senarai tidak dapat dimuatkan. Sila cuba semula.</td></tr>
                  ) : filtered.length === 0 ? (
                    <tr><td colSpan={tab === 'arkib' ? 9 : 7} className="py-8 text-center text-gray-400">
                      {tab === 'arkib' ? 'Tiada pengguna diarkib' : 'Tiada pengguna'}
                    </td></tr>
                  ) : filtered.map(u => (
                    <tr key={u.id} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary">{getInitials(u.nama)}</div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{u.nama}</span>
                            {u.school_admin_access && (
                              <Badge variant="info">Pentadbir Sekolah</Badge>
                            )}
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
                      {!isSchoolAdmin && <td className="py-3">
                        <div className="flex gap-1">
                          {tab === 'aktif' && (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => handleEdit(u)}><Pencil className="h-4 w-4" /></Button>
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
