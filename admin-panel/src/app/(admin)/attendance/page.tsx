'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, RefreshCw, Plus, Pencil, Trash2 } from 'lucide-react';
import {
  getTodayAttendance,
  getAttendanceReport,
  getAllUsers,
  getPendingAttendanceApprovals,
  approveAttendanceRecord,
  getAttendanceNetworkOutages,
  declareAttendanceNetworkOutage,
  bulkApproveOfflineAttendance,
  type AttendanceNetworkOutage,
  createSuperAdminAttendanceRecord,
  saveAttendanceRecord,
  deleteAttendanceRecord,
  type AttendanceFormPayload,
} from '@/lib/api';
import { formatDate, getToday, KATEGORI_LABELS, PUNCH_LABELS, STATUS_LABELS } from '@/lib/utils';
import type { Attendance, User } from '@/types';
import { getAdminSchoolContext, getAdminUser, isRestrictedSchoolAdminUser } from '@/lib/auth';

const EMPTY_FORM: AttendanceFormPayload = {
  user_id: '',
  tarikh: getToday(),
  masa: '07:30',
  punch_type: 'masuk_sekolah',
  status: 'hadir',
  lokasi: '',
};

export default function AttendancePage() {
  const currentAdmin = getAdminUser();
  const isSchoolAdmin = isRestrictedSchoolAdminUser(currentAdmin);
  const isSuperAdmin = currentAdmin?.role === 'super_admin';
  const hasOutageSchool = Boolean(isSuperAdmin
    ? getAdminSchoolContext()?.id
    : currentAdmin?.school_id);
  const [records, setRecords] = useState<Attendance[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<Attendance[]>([]);
  const [approvalError, setApprovalError] = useState('');
  const [outages, setOutages] = useState<AttendanceNetworkOutage[]>([]);
  const [outageDate, setOutageDate] = useState(getToday());
  const [outageMode, setOutageMode] = useState<AttendanceNetworkOutage['handling_mode']>('auto_approve');
  const [outageError, setOutageError] = useState('');
  const [outageMessage, setOutageMessage] = useState('');
  const [savingOutage, setSavingOutage] = useState(false);
  const [approvingId, setApprovingId] = useState('');
  const [showAllPending, setShowAllPending] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [kategoriFilter, setKategoriFilter] = useState('');
  const [viewMode, setViewMode] = useState<'today' | 'report'>('today');
  const [reportDate, setReportDate] = useState(getToday());
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Attendance | null>(null);
  const [form, setForm] = useState<AttendanceFormPayload>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const allUsers = await getAllUsers();
      setUsers(allUsers.filter((u) => u.kategori === 'guru' || u.kategori === 'akp'));
      try {
        setPendingApprovals(await getPendingAttendanceApprovals());
        setApprovalError('');
      } catch (approvalLoadError) {
        setPendingApprovals([]);
        setApprovalError(approvalLoadError instanceof Error
          ? approvalLoadError.message
          : 'Gagal memuatkan senarai pengesahan.');
      }
      if (hasOutageSchool) {
        try {
          setOutages(await getAttendanceNetworkOutages());
          setOutageError('');
        } catch (outageLoadError) {
          setOutages([]);
          setOutageError(outageLoadError instanceof Error
            ? outageLoadError.message
            : 'Gagal memuatkan rekod gangguan rangkaian.');
        }
      }
      if (viewMode === 'today') {
        setRecords(await getTodayAttendance());
      } else {
        setRecords(await getAttendanceReport({
          tarikh: reportDate,
          kategori: kategoriFilter || undefined,
          status: statusFilter || undefined,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuatkan rekod kehadiran.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [viewMode, reportDate, hasOutageSchool]);

  const filtered = records.filter((a) => {
    const matchSearch = !search ||
      a.users?.nama?.toLowerCase().includes(search.toLowerCase()) ||
      a.users?.no_kp?.includes(search);
    const matchStatus = !statusFilter || a.status === statusFilter;
    const matchKategori = !kategoriFilter || a.users?.kategori === kategoriFilter;
    return matchSearch && matchStatus && matchKategori;
  });
  const today = getToday();
  const visiblePendingApprovals = showAllPending
    ? pendingApprovals
    : pendingApprovals.filter((record) => record.tarikh === today);

  const stats = {
    hadir: filtered.filter((a) => a.status === 'hadir').length,
    lewat: filtered.filter((a) => a.status === 'lewat').length,
    luar: filtered.filter((a) => a.status === 'luar_radius').length,
    total: filtered.length,
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, tarikh: viewMode === 'today' ? getToday() : reportDate });
    setError('');
    setShowForm(true);
  };

  const openEdit = (a: Attendance) => {
    setEditing(a);
    setForm({
      user_id: a.user_id,
      tarikh: a.tarikh,
      masa: a.masa?.slice(0, 5) || '07:30',
      punch_type: a.punch_type,
      status: a.status,
      lokasi: a.lokasi || '',
    });
    setError('');
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    if (isSchoolAdmin) return;
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (isSuperAdmin && !editing) {
        await createSuperAdminAttendanceRecord(form);
      } else {
        await saveAttendanceRecord(form, editing?.id);
      }
      setShowForm(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan rekod.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (isSchoolAdmin) return;
    if (!confirm('Padam rekod kehadiran ini?')) return;
    try {
      await deleteAttendanceRecord(id);
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Gagal memadam rekod.');
    }
  };

  const handleApprove = async (attendanceId: string) => {
    setApprovingId(attendanceId);
    setError('');
    try {
      await approveAttendanceRecord(attendanceId);
      setPendingApprovals((current) => current.filter((record) => record.id !== attendanceId));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengesahkan punch.');
    } finally {
      setApprovingId('');
    }
  };

  const handleDeclareOutage = async () => {
    if (!outageDate) return;
    if (outageMode === 'auto_approve' &&
      !confirm(`Semua punch offline bagi sekolah ini pada ${formatDate(outageDate)} akan diluluskan automatik. Teruskan?`)) {
      return;
    }
    setSavingOutage(true);
    setOutageError('');
    setOutageMessage('');
    try {
      const result = await declareAttendanceNetworkOutage(outageDate, outageMode);
      setOutageMessage(outageMode === 'auto_approve'
        ? `Gangguan didaftarkan. ${result.approved_count} punch offline sedia ada diluluskan; punch yang sync kemudian pada tarikh ini juga akan diluluskan automatik.`
        : `Gangguan didaftarkan. ${result.pending_count || 0} punch offline dimasukkan ke senarai pending untuk pengesahan pukal.`);
      await load();
    } catch (err) {
      setOutageError(err instanceof Error ? err.message : 'Gagal mendaftarkan gangguan rangkaian.');
    } finally {
      setSavingOutage(false);
    }
  };

  const handleBulkApproveOutage = async (date: string) => {
    if (!confirm(`Sahkan semua punch offline yang masih pending pada ${formatDate(date)}?`)) return;
    setSavingOutage(true);
    setOutageError('');
    setOutageMessage('');
    try {
      const result = await bulkApproveOfflineAttendance(date);
      setOutageMessage(`${result.approved_count} punch offline pada ${formatDate(date)} telah disahkan.`);
      await load();
    } catch (err) {
      setOutageError(err instanceof Error ? err.message : 'Gagal mengesahkan punch secara pukal.');
    } finally {
      setSavingOutage(false);
    }
  };

  const approvalLabel = (record: Attendance) => {
    if (!record.approval_status) return null;
    const typeLabel = record.approval_type === 'luar_kawasan'
      ? 'Luar kawasan'
      : record.approval_type === 'offline_luar_kawasan'
        ? 'Offline · luar kawasan'
        : 'Offline';
    return `${typeLabel} (${record.approval_status === 'approved' ? 'disahkan' : 'perlu pengesahan'})`;
  };

  return (
    <div>
      <Header title="Kehadiran" subtitle="Senarai kehadiran harian — tambah, edit atau padam rekod punch" />
      <div className="p-4 lg:p-8 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Punch Menunggu Pengesahan ({visiblePendingApprovals.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {approvalError ? (
              <p role="alert" className="text-sm text-red-600">{approvalError}</p>
            ) : visiblePendingApprovals.length === 0 ? (
              <p className="text-sm text-gray-500">Tiada punch menunggu pengesahan hari ini.</p>
            ) : (
              <div className="space-y-3">
                {visiblePendingApprovals.map((record) => (
                  <div key={record.id} className="flex flex-wrap items-center justify-between gap-3 border-b pb-3 last:border-0 last:pb-0">
                    <div>
                      <p className="font-medium">{record.users?.nama || '-'}</p>
                      <p className="text-sm text-gray-500">
                        {PUNCH_LABELS[record.punch_type]} · {formatDate(record.tarikh)} {record.masa?.slice(0, 5)} · {approvalLabel(record)}
                      </p>
                    </div>
                    <Button size="sm" onClick={() => handleApprove(record.id)} disabled={approvingId === record.id}>
                      {approvingId === record.id ? 'Mengesahkan...' : 'Sahkan punch'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {pendingApprovals.some((record) => record.tarikh !== today) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-3"
                onClick={() => setShowAllPending((current) => !current)}
              >
                {showAllPending ? 'Tunjukkan rekod hari ini sahaja' : 'Lihat semua rekod'}
              </Button>
            )}
            {hasOutageSchool ? (
              <div className="mt-5 border-t pt-5 space-y-4">
                <div>
                  <h3 className="font-semibold">Hari gangguan rangkaian</h3>
                  <p className="text-sm text-gray-500">
                    Daftarkan gangguan bagi sekolah dan tarikh. Hanya punch offline pada tarikh tersebut terlibat.
                  </p>
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="text-sm font-medium">Tarikh gangguan</label>
                    <Input type="date" value={outageDate} onChange={(event) => setOutageDate(event.target.value)} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Kaedah pengesahan</label>
                    <select
                      className="mt-1 h-10 rounded-lg border px-3 text-sm"
                      value={outageMode}
                      onChange={(event) => setOutageMode(event.target.value as AttendanceNetworkOutage['handling_mode'])}
                    >
                      <option value="bulk_approve">Semak dan sahkan secara pukal</option>
                      <option value="auto_approve">Lulus automatik semua punch offline</option>
                    </select>
                  </div>
                  <Button onClick={handleDeclareOutage} disabled={savingOutage || !outageDate}>
                    {savingOutage ? 'Menyimpan...' : 'Daftar gangguan'}
                  </Button>
                </div>
                {outageError && <p role="alert" className="text-sm text-red-600">{outageError}</p>}
                {outageMessage && <p role="status" className="text-sm text-green-700">{outageMessage}</p>}
                {outages.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Gangguan didaftarkan</p>
                    {outages.map((outage) => {
                      const waiting = pendingApprovals.filter(
                        (record) => record.tarikh === outage.outage_date && record.is_offline,
                      ).length;
                      return (
                        <div key={outage.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                          <div>
                            <p className="font-medium">{formatDate(outage.outage_date)}</p>
                            <p className="text-sm text-gray-500">
                              {outage.handling_mode === 'auto_approve'
                                ? 'Lulus automatik'
                                : `Pengesahan pukal · ${waiting} punch masih menunggu`}
                            </p>
                          </div>
                          {outage.handling_mode === 'bulk_approve' && waiting > 0 && (
                            <Button size="sm" onClick={() => handleBulkApproveOutage(outage.outage_date)} disabled={savingOutage}>
                              Sahkan {waiting} punch offline
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : isSuperAdmin ? (
              <p className="mt-5 border-t pt-5 text-sm text-gray-500">Pilih konteks sekolah dahulu untuk mengurus hari gangguan rangkaian.</p>
            ) : null}
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex flex-wrap gap-3 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input placeholder="Cari nama atau No KP..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-10 rounded-lg border px-3 text-sm">
              <option value="">Semua Status</option>
              <option value="hadir">Hadir</option>
              <option value="lewat">Lewat</option>
              <option value="luar_radius">Luar Radius</option>
              <option value="awal">Keluar Awal</option>
            </select>
            <select value={kategoriFilter} onChange={(e) => setKategoriFilter(e.target.value)} className="h-10 rounded-lg border px-3 text-sm">
              <option value="">Semua Kategori</option>
              <option value="guru">Guru</option>
              <option value="akp">AKP</option>
            </select>
            {viewMode === 'report' && (
              <Input type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} className="w-auto" />
            )}
          </div>
          <div className="flex gap-2">
            {!isSchoolAdmin && <Button onClick={openCreate} size="sm"><Plus className="h-4 w-4" /> {isSuperAdmin ? 'Tambah Punch' : 'Tambah Rekod'}</Button>}
            <Button variant={viewMode === 'today' ? 'default' : 'outline'} size="sm" onClick={() => setViewMode('today')}>Hari Ini</Button>
            <Button variant={viewMode === 'report' ? 'default' : 'outline'} size="sm" onClick={() => setViewMode('report')}>Laporan</Button>
            <Button variant="outline" size="sm" onClick={load} disabled={loading}><RefreshCw className="h-4 w-4" /> Muat Semula</Button>
          </div>
        </div>

        {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">Gagal memuatkan kehadiran: {error}</p>}

        {!isSchoolAdmin && showForm && (
          <Card>
            <CardHeader>
              <CardTitle>{editing ? 'Edit Rekod Kehadiran' : 'Tambah Rekod Kehadiran'}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="text-sm font-medium">Guru / AKP</label>
                  <select
                    className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"
                    value={form.user_id}
                    onChange={(e) => setForm({ ...form, user_id: e.target.value })}
                    required
                    disabled={!!editing}
                  >
                    <option value="">— Pilih —</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>{u.nama} ({KATEGORI_LABELS[u.kategori]})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Tarikh</label>
                  <Input type="date" value={form.tarikh} onChange={(e) => setForm({ ...form, tarikh: e.target.value })} required />
                </div>
                <div>
                  <label className="text-sm font-medium">Masa</label>
                  <Input type="time" value={form.masa} onChange={(e) => setForm({ ...form, masa: e.target.value })} required />
                </div>
                <div>
                  <label className="text-sm font-medium">Jenis Punch</label>
                  <select
                    className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"
                    value={form.punch_type}
                    onChange={(e) => setForm({ ...form, punch_type: e.target.value as Attendance['punch_type'] })}
                    required
                  >
                    <option value="masuk_sekolah">Punch Masuk</option>
                    <option value="keluar_sekolah">Punch Keluar</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Status</label>
                  <select
                    className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as Attendance['status'] })}
                    required
                  >
                    <option value="hadir">Hadir</option>
                    <option value="lewat">Lewat</option>
                    <option value="luar_radius">Luar Radius</option>
                    <option value="awal">Keluar Awal</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Lokasi (pilihan)</label>
                  <Input value={form.lokasi || ''} onChange={(e) => setForm({ ...form, lokasi: e.target.value })} placeholder="cth. SMK SEMOP DARO" />
                </div>
                {error && <p className="text-sm text-red-600 sm:col-span-2 lg:col-span-3">{error}</p>}
                <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
                  <Button type="submit" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan'}</Button>
                  <Button type="button" variant="outline" onClick={() => { setShowForm(false); setEditing(null); setError(''); }}>Batal</Button>
                </div>
              </form>
              {!isSuperAdmin && (
                <p className="mt-3 text-xs text-gray-500">
                  Rekod manual ditandakan sebagai <code>admin_manual</code>. Satu guru hanya boleh ada satu punch masuk dan satu punch keluar sehari.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Jumlah Rekod</p><p className="text-2xl font-bold text-primary">{stats.total}</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Hadir</p><p className="text-2xl font-bold text-green-600">{stats.hadir}</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Lewat</p><p className="text-2xl font-bold text-yellow-600">{stats.lewat}</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Luar Radius</p><p className="text-2xl font-bold text-red-600">{stats.luar}</p></CardContent></Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{viewMode === 'today' ? `Kehadiran Hari Ini — ${formatDate(getToday())}` : `Laporan Kehadiran — ${formatDate(reportDate)}`}</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-gray-500">
                      <th className="pb-3 font-medium">Nama</th>
                      <th className="pb-3 font-medium">Tarikh</th>
                      <th className="pb-3 font-medium">Kategori</th>
                      <th className="pb-3 font-medium">Jenis</th>
                      <th className="pb-3 font-medium">Masa</th>
                      <th className="pb-3 font-medium">Lokasi</th>
                      <th className="pb-3 font-medium">Status</th>
                      {!isSchoolAdmin && <th className="pb-3 font-medium text-right">Tindakan</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 ? (
                      <tr><td colSpan={8} className="py-8 text-center text-gray-400">Tiada rekod kehadiran</td></tr>
                    ) : filtered.map((a) => (
                      <tr key={a.id} className="border-b last:border-0 hover:bg-gray-50">
                        <td className="py-3 font-medium">{a.users?.nama || '-'}</td>
                        <td className="py-3">{formatDate(a.tarikh)}</td>
                        <td className="py-3"><Badge variant="info">{KATEGORI_LABELS[a.users?.kategori || ''] || '-'}</Badge></td>
                        <td className="py-3">{PUNCH_LABELS[a.punch_type] || a.punch_type}</td>
                        <td className="py-3">{a.masa?.slice(0, 5)}</td>
                        <td className="py-3">{a.lokasi || '-'}</td>
                        <td className="py-3">
                          <Badge variant={a.status === 'hadir' ? 'success' : a.status === 'lewat' ? 'warning' : 'danger'}>
                            {STATUS_LABELS[a.status]}
                          </Badge>
                          {a.device_id === 'admin_manual' && (
                            <span className="ml-1 text-xs text-gray-400">(manual)</span>
                          )}
                          {a.is_offline && (
                            <span className="ml-1 text-xs text-amber-600">(offline)</span>
                          )}
                          {approvalLabel(a) && (
                            <span className={`ml-1 text-xs ${a.approval_status === 'approved' ? 'text-green-700' : 'font-semibold text-amber-700'}`}>
                              ({approvalLabel(a)})
                            </span>
                          )}
                        </td>
                        {!isSchoolAdmin && <td className="py-3 text-right">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => openEdit(a)} title="Edit"><Pencil className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="sm" onClick={() => handleDelete(a.id)} title="Padam"><Trash2 className="h-4 w-4 text-red-500" /></Button>
                          </div>
                        </td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
