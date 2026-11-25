'use client';

import { useEffect, useMemo, useState } from 'react';
import { adminRequest } from '@/lib/account-requests-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type School = { id: string; name: string; status: string };
type SystemAdmin = {
  id: string;
  nama: string;
  no_kp: string;
  role: string;
  status: string;
  school_id: string | null;
  created_at: string | null;
};
type FormState = {
  nama: string;
  no_kp: string;
  school_id: string;
  jawatan: string;
  telefon: string;
  emel: string;
};

const EMPTY_FORM: FormState = {
  nama: '',
  no_kp: '',
  school_id: '',
  jawatan: '',
  telefon: '',
  emel: '',
};

export default function SystemAdminsPage() {
  const [schools, setSchools] = useState<School[]>([]);
  const [admins, setAdmins] = useState<SystemAdmin[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [schoolFilter, setSchoolFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      adminRequest<{ data: School[] }>('/api/admin/account-requests?type=schools'),
      adminRequest<{ data: SystemAdmin[] }>('/api/admin/users?action=system-admins'),
    ]).then(([schoolResult, adminResult]) => {
      if (!active) return;
      setSchools(schoolResult.data);
      setAdmins(adminResult.data);
      const firstActiveSchool = schoolResult.data.find(school => school.status === 'active');
      if (firstActiveSchool) setForm(current => ({ ...current, school_id: firstActiveSchool.id }));
    }).catch(loadError => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Senarai System Admin gagal dimuatkan.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const activeSchools = useMemo(() => schools.filter(school => school.status === 'active'), [schools]);
  const visibleAdmins = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const searchDigits = normalizedSearch.replace(/\D/g, '');
    return admins.filter(admin => {
      const schoolName = schools.find(school => school.id === admin.school_id)?.name || '';
      const matchesSchool = schoolFilter === 'all' || admin.school_id === schoolFilter;
      const matchesSearch = !normalizedSearch
        || admin.nama.toLowerCase().includes(normalizedSearch)
        || (searchDigits.length > 0 && admin.no_kp.includes(searchDigits))
        || schoolName.toLowerCase().includes(normalizedSearch);
      return matchesSchool && matchesSearch;
    });
  }, [admins, schools, schoolFilter, search]);

  async function createSystemAdmin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const result = await adminRequest<{ data: SystemAdmin }>(
        '/api/admin/users?action=system-admins',
        {
          ...form,
          nama: form.nama.trim(),
          no_kp: form.no_kp.replace(/\D/g, ''),
          jawatan: form.jawatan.trim(),
          telefon: form.telefon.trim(),
          emel: form.emel.trim(),
        },
      );
      setAdmins(current => [...current, result.data].sort((a, b) => a.nama.localeCompare(b.nama)));
      setForm(current => ({ ...EMPTY_FORM, school_id: current.school_id }));
      setSuccess(`Akaun System Admin untuk ${result.data.nama} berjaya dicipta.`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Akaun System Admin gagal dicipta.');
    } finally {
      setSaving(false);
    }
  }

  return <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
    <header>
      <h1 className="text-2xl font-bold text-slate-900">System Admin Semua Sekolah</h1>
      <p className="mt-1 text-sm text-slate-600">Lihat akaun System Admin mengikut sekolah dan cipta akaun untuk mana-mana sekolah aktif.</p>
    </header>

    {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {success && <p role="status" className="rounded-lg bg-green-50 p-4 text-sm text-green-800">{success}</p>}

    <section className="rounded-xl border bg-white p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-slate-900">Cipta akaun System Admin</h2>
      <p className="mt-1 text-sm text-slate-600">Akaun baharu terus aktif dan log masuk menggunakan No. Kad Pengenalan.</p>
      <form className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={createSystemAdmin}>
        <label className="space-y-1 text-sm font-medium text-slate-700">
          Nama penuh
          <Input required maxLength={255} value={form.nama} onChange={event => setForm(current => ({ ...current, nama: event.target.value }))} />
        </label>
        <label className="space-y-1 text-sm font-medium text-slate-700">
          No. Kad Pengenalan
          <Input required inputMode="numeric" maxLength={12} value={form.no_kp} onChange={event => setForm(current => ({ ...current, no_kp: event.target.value.replace(/\D/g, '').slice(0, 12) }))} />
        </label>
        <label className="space-y-1 text-sm font-medium text-slate-700">
          Sekolah
          <select
            required
            className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={form.school_id}
            onChange={event => setForm(current => ({ ...current, school_id: event.target.value }))}
          >
            <option value="">Pilih sekolah aktif</option>
            {activeSchools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium text-slate-700">
          Jawatan (pilihan)
          <Input maxLength={255} value={form.jawatan} onChange={event => setForm(current => ({ ...current, jawatan: event.target.value }))} />
        </label>
        <label className="space-y-1 text-sm font-medium text-slate-700">
          Telefon (pilihan)
          <Input maxLength={20} value={form.telefon} onChange={event => setForm(current => ({ ...current, telefon: event.target.value }))} />
        </label>
        <label className="space-y-1 text-sm font-medium text-slate-700">
          E-mel (pilihan)
          <Input type="email" maxLength={255} value={form.emel} onChange={event => setForm(current => ({ ...current, emel: event.target.value }))} />
        </label>
        <div className="sm:col-span-2 lg:col-span-3">
          <Button type="submit" disabled={saving || activeSchools.length === 0}>
            {saving ? 'Mencipta akaun…' : 'Cipta System Admin'}
          </Button>
          {activeSchools.length === 0 && <p className="mt-2 text-sm text-amber-700">Tiada sekolah aktif untuk dipilih.</p>}
        </div>
      </form>
    </section>

    <section className="rounded-xl border bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Senarai System Admin</h2>
          <p className="mt-1 text-sm text-slate-600">{visibleAdmins.length} akaun</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input aria-label="Cari System Admin" placeholder="Cari nama, No. KP atau sekolah" value={search} onChange={event => setSearch(event.target.value)} />
          <select
            aria-label="Tapis mengikut sekolah"
            className="h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={schoolFilter}
            onChange={event => setSchoolFilter(event.target.value)}
          >
            <option value="all">Semua sekolah</option>
            {schools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}
          </select>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead><tr className="border-b text-slate-500">
            <th className="py-3 pr-4 font-medium">Nama</th>
            <th className="py-3 pr-4 font-medium">No. KP</th>
            <th className="py-3 pr-4 font-medium">Sekolah</th>
            <th className="py-3 pr-4 font-medium">Status akaun</th>
            <th className="py-3 font-medium">Tarikh daftar</th>
          </tr></thead>
          <tbody>
            {visibleAdmins.map(admin => {
              const schoolName = schools.find(school => school.id === admin.school_id)?.name
                || (admin.school_id ? 'Sekolah tidak ditemui' : 'Tiada sekolah dipautkan');
              return <tr key={admin.id} className="border-b last:border-0">
                <td className="py-3 pr-4 font-medium text-slate-900">{admin.nama}</td>
                <td className="py-3 pr-4">{admin.no_kp}</td>
                <td className="py-3 pr-4">{schoolName}</td>
                <td className="py-3 pr-4">{admin.status}</td>
                <td className="py-3">{admin.created_at && Number.isFinite(Date.parse(admin.created_at))
                  ? new Date(admin.created_at).toLocaleDateString('ms-MY')
                  : '—'}</td>
              </tr>;
            })}
          </tbody>
        </table>
        {loading && <p className="py-6 text-center text-sm text-slate-500">Memuatkan senarai…</p>}
        {!loading && visibleAdmins.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Tiada akaun System Admin ditemui.</p>}
      </div>
    </section>
  </main>;
}
