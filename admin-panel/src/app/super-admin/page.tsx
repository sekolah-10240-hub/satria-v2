'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { adminRequest } from '@/lib/account-requests-api';
import { clearAdminSchoolContext, getAdminUser, setAdminSchoolContext } from '@/lib/auth';
import { ArrowRight, Building2, ClipboardCheck, Users, Pencil, Check, X } from 'lucide-react';

type School = { id: string; name: string; status: string };
type Request = { id: string; status: string };
type SchoolUser = { id: string; nama: string; role: string; status: string; school_id: string | null; created_at?: string | null };
type RegistrationSort = 'earliest' | 'latest';
type RegistrationMode = { require_approval: boolean };

function SuperAdminHomeContent() {
  const router = useRouter();
  const section = useSearchParams().get('section');
  const [schools, setSchools] = useState<School[]>([]);
  const [users, setUsers] = useState<SchoolUser[]>([]);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editedName, setEditedName] = useState('');
  const [selectedSchool, setSelectedSchool] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('all');
  const [registrationSort, setRegistrationSort] = useState<RegistrationSort>('earliest');
  const [saving, setSaving] = useState(false);
  const [requireApproval, setRequireApproval] = useState(true);
  const [savingApprovalMode, setSavingApprovalMode] = useState(false);
  const [approvalModeMessage, setApprovalModeMessage] = useState('');
  const user = getAdminUser();
  const loadSummary = useCallback(() => Promise.all([
    adminRequest<{ data: School[] }>('/api/admin/account-requests?type=schools'),
    adminRequest<{ data: Request[] }>('/api/admin/account-requests?type=school&status=pending'),
    adminRequest<{ data: SchoolUser[] }>('/api/admin/users?type=school-users'),
    adminRequest<{ data: RegistrationMode }>('/api/admin/account-requests?type=registration-mode'),
  ]).then(([schoolData, requestData, userData, registrationMode]) => {
    setSchools(schoolData.data);
    setPending(requestData.data.length);
    setUsers(userData.data);
    setRequireApproval(registrationMode.data.require_approval);
  }), []);
  useEffect(() => {
    clearAdminSchoolContext();
    loadSummary().catch(err => setError(err instanceof Error ? err.message : 'Gagal memuatkan ringkasan.'));
  }, [loadSummary]);
  function openSchoolDashboard(school: School) {
    setAdminSchoolContext({ id: school.id, name: school.name });
    router.push('/dashboard');
  }
  function beginEdit(account: SchoolUser) {
    setEditingId(account.id);
    setEditedName(account.nama);
    setSelectedSchool(account.school_id || '');
  }
  async function saveSchool(account: SchoolUser) {
    setSaving(true);
    setError('');
    try {
      const result = await adminRequest<{ data: SchoolUser }>('/api/admin/users?action=edit-school-user', { id: account.id, nama: editedName, school_id: selectedSchool || null });
      setUsers(current => current.map(item => item.id === account.id ? result.data : item));
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sekolah pengguna gagal dikemaskini.');
    } finally {
      setSaving(false);
    }
  }
  async function saveApprovalMode() {
    setSavingApprovalMode(true);
    setApprovalModeMessage('');
    setError('');
    try {
      const result = await adminRequest<{ data: RegistrationMode }>(
        '/api/admin/account-requests?type=registration-mode',
        { require_approval: requireApproval },
      );
      setRequireApproval(result.data.require_approval);
      setApprovalModeMessage(result.data.require_approval
        ? 'Pendaftaran baharu kini memerlukan kelulusan Super Admin.'
        : 'Pendaftaran baharu kini diluluskan secara automatik.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tetapan kelulusan gagal disimpan.');
    } finally {
      setSavingApprovalMode(false);
    }
  }
  const active = schools.filter(school => school.status === 'active').length;
  const filteredUsers = schoolFilter === 'all' ? users : users.filter(account => account.school_id === schoolFilter);
  const sortedFilteredUsers = [...filteredUsers].sort((a, b) => {
    const aDate = a.created_at ? Date.parse(a.created_at) : NaN;
    const bDate = b.created_at ? Date.parse(b.created_at) : NaN;
    const aHasDate = Number.isFinite(aDate);
    const bHasDate = Number.isFinite(bDate);
    if (aHasDate !== bHasDate) return aHasDate ? -1 : 1;
    if (!aHasDate || aDate === bDate) return a.nama.localeCompare(b.nama);
    return registrationSort === 'earliest' ? aDate - bDate : bDate - aDate;
  });
  return <main className="min-h-screen bg-slate-50">
    <div className="mx-auto max-w-6xl space-y-8 p-6">
      {!section && <>
      <section><h1 className="text-2xl font-bold text-slate-900">Selamat datang, {user?.nama || 'Super Admin'}</h1><p className="mt-1 text-slate-600">Semak pendaftaran dan status akses sekolah SATRIA.</p></section>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-white p-5"><Building2 className="mb-3 h-6 w-6 text-indigo-700" /><p className="text-sm text-slate-500">Jumlah sekolah</p><p className="text-3xl font-bold">{schools.length}</p></div>
        <div className="rounded-xl border bg-white p-5"><Building2 className="mb-3 h-6 w-6 text-green-700" /><p className="text-sm text-slate-500">Sekolah aktif</p><p className="text-3xl font-bold">{active}</p></div>
        <div className="rounded-xl border bg-white p-5"><Users className="mb-3 h-6 w-6 text-sky-700" /><p className="text-sm text-slate-500">Jumlah pengguna</p><p className="text-3xl font-bold">{users.length}</p></div>
        <div className="rounded-xl border bg-white p-5"><ClipboardCheck className="mb-3 h-6 w-6 text-amber-700" /><p className="text-sm text-slate-500">Permohonan menunggu</p><p className="text-3xl font-bold">{pending}</p></div>
      </section>
      <section className="rounded-xl border bg-white p-6">
        <h2 className="text-lg font-semibold">Bilangan pengguna mengikut sekolah</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {schools.map(school => {
            const members = users.filter(account => account.school_id === school.id);
            const activeMembers = members.filter(account => account.status === 'aktif').length;
            return <div key={school.id} className="rounded-lg border bg-slate-50 p-4">
              <p className="truncate font-medium text-slate-900" title={school.name}>{school.name}</p>
              <p className="mt-2 text-3xl font-bold text-indigo-800">{members.length}</p>
              <p className="text-xs text-slate-500">pengguna · {activeMembers} aktif</p>
            </div>;
          })}
          {users.some(account => !account.school_id) && <div className="rounded-lg border border-dashed bg-slate-50 p-4">
            <p className="font-medium text-slate-900">Tiada sekolah dipautkan</p>
            <p className="mt-2 text-3xl font-bold text-slate-600">{users.filter(account => !account.school_id).length}</p>
            <p className="text-xs text-slate-500">pengguna</p>
          </div>}
          {schools.length === 0 && <p className="text-sm text-slate-600">Tiada sekolah.</p>}
        </div>
      </section>
      </>}
      {section === 'pendaftaran' && <>
      <section className="rounded-xl border bg-white p-6">
        <h2 className="text-lg font-semibold">Kelulusan pendaftaran Admin Sistem</h2>
        <p className="mt-1 text-sm text-slate-600">Tetapan ini hanya mengubah permohonan baharu. Permohonan yang sedang menunggu tidak akan diluluskan secara automatik.</p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <label htmlFor="school-registration-require-approval" className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <input
              id="school-registration-require-approval"
              type="checkbox"
              className="h-4 w-4 accent-indigo-700"
              checked={requireApproval}
              onChange={event => { setRequireApproval(event.target.checked); setApprovalModeMessage(''); }}
              disabled={savingApprovalMode}
            />
            Perlu kelulusan Super Admin
          </label>
          <Button onClick={saveApprovalMode} disabled={savingApprovalMode}>
            {savingApprovalMode ? 'Menyimpan…' : 'Simpan tetapan'}
          </Button>
          <span className="text-sm text-slate-600">{requireApproval ? 'Mod semasa: semakan manual' : 'Mod semasa: lulus automatik'}</span>
        </div>
        {approvalModeMessage && <p role="status" className="mt-3 text-sm text-green-700">{approvalModeMessage}</p>}
      </section>
      </>}
      {section === 'sekolah' && <>
      <section className="space-y-4 rounded-xl border bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Pilih sekolah</h2>
            <p className="mt-1 text-sm text-slate-600">Pilih satu sekolah untuk masuk ke dashboard sekolah tersebut.</p>
          </div>
        </div>
        <div className="divide-y overflow-hidden rounded-lg border bg-white">
          {schools.filter(school => school.status === 'active').map(school => <button
            key={school.id}
            type="button"
            onClick={() => openSchoolDashboard(school)}
            className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-indigo-50 focus-visible:bg-indigo-50 focus-visible:outline-none"
            aria-label={`Buka dashboard ${school.name}`}
          >
            <span className="min-w-0 truncate font-medium text-slate-900">{school.name}</span>
            <span className="flex shrink-0 items-center gap-3">
              <span className="text-sm capitalize text-slate-500">{school.status}</span>
              <ArrowRight className="h-4 w-4 text-indigo-700" />
            </span>
          </button>)}
          {!schools.some(school => school.status === 'active') && <p className="p-4 text-sm text-slate-600">Tiada sekolah aktif untuk dibuka.</p>}
        </div>
      </section>
      </>}
      {section === 'pengguna' && <>
      <section className="rounded-xl border bg-white p-6">
        <h2 className="text-lg font-semibold">Pengguna mengikut sekolah</h2>
        <p className="mt-1 text-sm text-slate-600">Nama sekolah dipaparkan berdasarkan sekolah yang dipautkan. Gunakan butang edit untuk mengemas kini maklumat pengguna atau menukar sekolahnya.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label htmlFor="school-user-filter" className="text-sm font-medium text-slate-700">Tapis mengikut sekolah</label>
          <select id="school-user-filter" className="min-w-64 rounded-md border bg-white px-3 py-2 text-sm" value={schoolFilter} onChange={event => setSchoolFilter(event.target.value)}>
            <option value="all">Semua sekolah</option>
            <option value="">Tiada sekolah dipautkan</option>
            {schools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}
          </select>
          <label htmlFor="school-user-registration-sort" className="text-sm font-medium text-slate-700">Susun tarikh daftar</label>
          <select id="school-user-registration-sort" className="rounded-md border bg-white px-3 py-2 text-sm" value={registrationSort} onChange={event => setRegistrationSort(event.target.value as RegistrationSort)}>
            <option value="earliest">Terawal dahulu</option>
            <option value="latest">Terbaru dahulu</option>
          </select>
          <span className="text-sm text-slate-500">{filteredUsers.length} pengguna</span>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b text-slate-500"><th className="py-3 pr-4 font-medium">Nama pengguna</th><th className="py-3 pr-4 font-medium">Tarikh daftar</th><th className="py-3 pr-4 font-medium">Peranan</th><th className="py-3 pr-4 font-medium">Sekolah</th><th className="py-3 pr-4 font-medium">Status</th><th className="py-3 font-medium">Tindakan</th></tr></thead>
            <tbody>{sortedFilteredUsers.map(account => {
              const school = schools.find(item => item.id === account.school_id);
              const isEditing = editingId === account.id;
              return <tr key={account.id} className="border-b last:border-0">
                <td className="py-3 pr-4 font-medium">{isEditing ? <input aria-label={`Nama pengguna ${account.nama}`} className="w-full min-w-52 rounded-md border px-3 py-2 font-normal" value={editedName} onChange={event => setEditedName(event.target.value)} /> : account.nama}</td>
                <td className="py-3 pr-4">{account.created_at && Number.isFinite(Date.parse(account.created_at)) ? new Date(account.created_at).toLocaleDateString('ms-MY') : '—'}</td>
                <td className="py-3 pr-4">{account.role}</td>
                <td className="py-3 pr-4">{isEditing ? <select aria-label={`Sekolah untuk ${account.nama}`} className="w-full min-w-52 rounded-md border px-3 py-2" value={selectedSchool} onChange={event => setSelectedSchool(event.target.value)}><option value="">Tiada sekolah dipautkan</option>{schools.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select> : school?.name || (account.school_id ? 'Sekolah tidak ditemui' : 'Tiada sekolah dipautkan')}</td>
                <td className="py-3 pr-4">{account.status}</td>
                <td className="py-3">{isEditing ? <div className="flex gap-2"><Button size="sm" onClick={() => saveSchool(account)} disabled={saving}><Check className="mr-1 h-4 w-4" />Simpan</Button><Button size="sm" variant="outline" onClick={() => setEditingId(null)} disabled={saving}><X className="mr-1 h-4 w-4" />Batal</Button></div> : <Button size="sm" variant="outline" onClick={() => beginEdit(account)}><Pencil className="mr-1 h-4 w-4" />Edit</Button>}</td>
              </tr>;
            })}</tbody>
          </table>
          {filteredUsers.length === 0 && !error && <p className="py-6 text-center text-slate-500">{users.length === 0 ? 'Tiada data pengguna.' : 'Tiada pengguna untuk sekolah yang dipilih.'}</p>}
        </div>
      </section>
      </>}
    </div>
  </main>;
}

export default function SuperAdminHome() {
  return <Suspense fallback={<div className="p-10 text-center">Memuatkan…</div>}>
    <SuperAdminHomeContent />
  </Suspense>;
}
