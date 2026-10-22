'use client';

import { type FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/layout/sidebar';
import { Button } from '@/components/ui/button';
import { adminRequest } from '@/lib/account-requests-api';
import { getAdminUser } from '@/lib/auth';
import { Archive, ArrowLeft, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';

type RequestRow = {
  id: string; nama: string; no_kp: string; jawatan: string | null;
  telefon: string | null; emel: string | null; status: 'pending' | 'approved' | 'rejected';
  created_at: string; review_note: string | null;
  schools?: { id: string; name: string; registration_no: string | null; status: string };
};
type SchoolRow = { id: string; name: string; registration_no: string | null; status: 'pending' | 'active' | 'suspended' | 'rejected' | 'archived' };

export default function SchoolRequestsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [schools, setSchools] = useState<SchoolRow[]>([]);
  const [status, setStatus] = useState<RequestRow['status']>('pending');
  const [selected, setSelected] = useState<RequestRow | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [schoolFormOpen, setSchoolFormOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<SchoolRow | null>(null);
  const [schoolName, setSchoolName] = useState('');
  const [registrationNo, setRegistrationNo] = useState('');
  const isSuperAdmin = getAdminUser()?.role === 'super_admin';

  useEffect(() => {
    if (!isSuperAdmin) return;
    let active = true;
    setError('');
    adminRequest<{ data: RequestRow[] }>(`/api/admin/account-requests?type=school&status=${status}`)
      .then(result => { if (active) setRows(result.data); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Gagal memuatkan permohonan.'); });
    adminRequest<{ data: SchoolRow[] }>('/api/admin/account-requests?type=schools')
      .then(result => { if (active) setSchools(result.data); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Gagal memuatkan sekolah.'); });
    return () => { active = false; };
  }, [isSuperAdmin, status, refresh]);

  async function review(decision: 'approved' | 'rejected') {
    if (!selected || busy) return;
    if (decision === 'rejected' && !note.trim()) { setError('Nyatakan sebab penolakan.'); return; }
    setBusy(true); setError('');
    try {
      await adminRequest('/api/admin/account-requests?type=school', { id: selected.id, decision, note });
      setSelected(null); setNote(''); setRefresh(value => value + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Semakan gagal.'); }
    finally { setBusy(false); }
  }

  async function setSchoolStatus(school: SchoolRow) {
    const next = school.status === 'active' ? 'suspended' : 'active';
    setBusy(true); setError('');
    try {
      await adminRequest('/api/admin/account-requests?type=schools', { id: school.id, status: next });
      setRefresh(value => value + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Status sekolah gagal dikemas kini.'); }
    finally { setBusy(false); }
  }

  async function archiveSchool(school: SchoolRow) {
    if (busy || !['active', 'suspended'].includes(school.status)) return;
    if (!window.confirm(`Arkibkan sekolah "${school.name}"? Semua data akan dikekalkan, tetapi akses dashboard sekolah dihentikan. Sekolah boleh dipulihkan kemudian.`)) return;
    setBusy(true); setError('');
    try {
      await adminRequest('/api/admin/account-requests?type=schools', { action: 'archive', id: school.id });
      setRefresh(value => value + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Sekolah gagal diarkibkan.'); }
    finally { setBusy(false); }
  }

  async function restoreSchool(school: SchoolRow) {
    if (busy || school.status !== 'archived') return;
    if (!window.confirm(`Pulihkan sekolah "${school.name}"? Akses sekolah akan diaktifkan semula.`)) return;
    setBusy(true); setError('');
    try {
      await adminRequest('/api/admin/account-requests?type=schools', { action: 'restore', id: school.id });
      setRefresh(value => value + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Sekolah gagal dipulihkan.'); }
    finally { setBusy(false); }
  }

  function openSchoolForm(school?: SchoolRow) {
    setEditingSchool(school || null);
    setSchoolName(school?.name || '');
    setRegistrationNo(school?.registration_no || '');
    setSchoolFormOpen(true);
    setError('');
  }

  async function saveSchool(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      await adminRequest('/api/admin/account-requests?type=schools', {
        action: editingSchool ? 'update' : 'create',
        ...(editingSchool ? { id: editingSchool.id } : {}),
        name: schoolName,
        registration_no: registrationNo,
      });
      setSchoolFormOpen(false);
      setEditingSchool(null);
      setRefresh(value => value + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Maklumat sekolah gagal disimpan.'); }
    finally { setBusy(false); }
  }

  async function deleteSchool(school: SchoolRow) {
    if (busy || !window.confirm(`Padam sekolah "${school.name}"? Tindakan ini tidak boleh dibatalkan.`)) return;
    setBusy(true); setError('');
    try {
      await adminRequest('/api/admin/account-requests?type=schools', { id: school.id }, 'DELETE');
      setRefresh(value => value + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Sekolah gagal dipadam.'); }
    finally { setBusy(false); }
  }

  async function deleteRejectedSchool(school: SchoolRow) {
    if (busy || school.status === 'active' || school.status === 'pending') return;
    if (!window.confirm(`Tindakan kekal: sekolah "${school.name}", permohonannya, semua pengguna dan semua kandungan sekolah akan dipadam. Tindakan ini tidak boleh dibatalkan.`)) return;
    const confirmation = window.prompt(`Taip nama sekolah dengan tepat untuk mengesahkan pemadaman:\n${school.name}`);
    if (confirmation !== school.name) {
      if (confirmation !== null) setError('Nama sekolah tidak sepadan. Tiada data dipadam.');
      return;
    }
    setBusy(true); setError('');
    try {
      await adminRequest('/api/admin/account-requests?type=schools', {
        action: 'delete-rejected',
        id: school.id,
        confirm_name: confirmation,
      });
      setRefresh(value => value + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Pemadaman sekolah rejected gagal.'); }
    finally { setBusy(false); }
  }

  return <>
    <Header title="Permohonan dan Pengurusan Sekolah" subtitle="Semak pendaftaran sekolah dan urus maklumat sekolah." />
    <main className="p-6 space-y-5">
      {!isSuperAdmin ? <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">Akses Super Admin diperlukan.</p> : <>
        <div className="flex flex-wrap gap-3 items-center">
          <Button variant="outline" onClick={() => router.push('/super-admin')}><ArrowLeft className="mr-2 h-4 w-4" />Kembali ke Super Admin</Button>
          <label htmlFor="status">Status</label>
          <select id="status" className="border rounded-lg p-2" value={status} onChange={event => { setStatus(event.target.value as RequestRow['status']); setSelected(null); }}>
            <option value="pending">Menunggu semakan</option><option value="approved">Diluluskan</option><option value="rejected">Ditolak</option>
          </select>
          <Button variant="outline" onClick={() => setRefresh(value => value + 1)}>Muat semula</Button>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
        {selected && <section className="border rounded-xl bg-white p-5 space-y-3">
          <h2 className="text-lg font-semibold">{selected.schools?.name}</h2>
          <p>Pemohon: {selected.nama} · No. KP: {selected.no_kp}</p>
          <p>No. pendaftaran: {selected.schools?.registration_no || 'Tidak dinyatakan'}</p>
          <p>Telefon: {selected.telefon || '—'} · Emel: {selected.emel || '—'}</p>
          <label htmlFor="note">Catatan (wajib jika ditolak)</label>
          <textarea id="note" className="border rounded-lg p-3 w-full" maxLength={1000} value={note} onChange={event => setNote(event.target.value)} />
          <div className="flex gap-2"><Button disabled={busy} onClick={() => review('approved')}>Luluskan sekolah</Button><Button variant="outline" disabled={busy} onClick={() => review('rejected')}>Tolak</Button><Button variant="outline" onClick={() => setSelected(null)}>Batal</Button></div>
        </section>}
        <div className="overflow-x-auto border rounded-xl bg-white"><table className="w-full text-sm text-left"><thead><tr>{['Sekolah', 'Pemohon', 'Dihantar', 'Tindakan'].map(label => <th className="p-4" key={label}>{label}</th>)}</tr></thead>
          <tbody>{rows.map(row => <tr className="border-t" key={row.id}><td className="p-4"><strong>{row.schools?.name || '—'}</strong><br />{row.schools?.registration_no || 'Tiada nombor pendaftaran'}</td><td className="p-4">{row.nama}<br />{row.no_kp}</td><td className="p-4">{new Date(row.created_at).toLocaleString('ms-MY')}</td><td className="p-4">{row.status === 'pending' ? <Button variant="outline" onClick={() => { setSelected(row); setNote(''); }}>Semak</Button> : row.status}</td></tr>)}</tbody>
        </table>{rows.length === 0 && <p className="p-4">Tiada permohonan.</p>}</div>
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-semibold">Sekolah berdaftar</h2><p className="text-sm text-slate-600">Tambah, edit, padam atau urus akses sekolah.</p></div>
            <Button disabled={busy} onClick={() => openSchoolForm()}><Plus className="mr-2 h-4 w-4" />Tambah sekolah</Button>
          </div>
          {schoolFormOpen && <form onSubmit={saveSchool} className="grid gap-4 rounded-xl border bg-white p-5 sm:grid-cols-2">
            <h3 className="font-semibold sm:col-span-2">{editingSchool ? 'Edit sekolah' : 'Tambah sekolah'}</h3>
            <label className="space-y-1 text-sm font-medium">Nama sekolah
              <input required maxLength={255} className="w-full rounded-lg border p-2" value={schoolName} onChange={event => setSchoolName(event.target.value)} />
            </label>
            <label className="space-y-1 text-sm font-medium">No. pendaftaran (pilihan)
              <input maxLength={100} className="w-full rounded-lg border p-2" value={registrationNo} onChange={event => setRegistrationNo(event.target.value)} />
            </label>
            {!editingSchool && <p className="text-sm text-slate-600 sm:col-span-2">Sekolah baharu akan diwujudkan dengan akses aktif.</p>}
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setSchoolFormOpen(false)}>Batal</Button>
            </div>
          </form>}
          <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><thead><tr>{['Sekolah', 'Status', 'Akses', 'Tindakan'].map(label => <th className="p-4" key={label}>{label}</th>)}</tr></thead><tbody>
            {schools.map(school => <tr key={school.id} className="border-t"><td className="p-4">{school.name}<br />{school.registration_no || 'Tiada nombor pendaftaran'}</td><td className="p-4">{school.status}</td><td className="p-4">{school.status === 'active' || school.status === 'suspended' ? <Button variant="outline" disabled={busy} onClick={() => setSchoolStatus(school)}>{school.status === 'active' ? 'Gantung akses' : 'Aktifkan akses'}</Button> : school.status === 'archived' ? <span className="text-sm text-slate-500">Akses diarkibkan</span> : '—'}</td><td className="p-4"><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => openSchoolForm(school)}><Pencil className="mr-2 h-4 w-4" />Edit</Button>{school.status === 'active' || school.status === 'suspended' ? <Button type="button" variant="outline" disabled={busy} onClick={() => archiveSchool(school)}><Archive className="mr-2 h-4 w-4" />Arkib</Button> : school.status === 'archived' ? <Button type="button" variant="outline" disabled={busy} onClick={() => restoreSchool(school)}><RotateCcw className="mr-2 h-4 w-4" />Pulihkan</Button> : null}{school.status === 'rejected' || school.status === 'suspended' || school.status === 'archived' ? <Button type="button" variant="destructive" disabled={busy} onClick={() => deleteRejectedSchool(school)}><Trash2 className="mr-2 h-4 w-4" />Padam sekolah + semua data</Button> : <Button type="button" variant="outline" disabled={busy} onClick={() => deleteSchool(school)}><Trash2 className="mr-2 h-4 w-4" />Padam</Button>}</div></td></tr>)}
          </tbody></table>{schools.length === 0 && <p className="p-4">Tiada sekolah.</p>}</div>
        </section>
      </>}
    </main>
  </>;
}
