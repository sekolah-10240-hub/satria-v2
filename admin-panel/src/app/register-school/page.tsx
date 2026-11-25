'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ADMIN_API_BASE } from '@/lib/auth';
import { School } from 'lucide-react';

export default function RegisterSchoolPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [approvalRequired, setApprovalRequired] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${ADMIN_API_BASE}/api/account-requests`, { cache: 'no-store' })
      .then(async response => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Tetapan pendaftaran tidak dapat dimuatkan.');
        if (active) setApprovalRequired(result.system_admin_approval_required !== false);
      })
      .catch(err => {
        if (active) setError(err instanceof Error ? err.message : 'Tetapan pendaftaran tidak dapat dimuatkan.');
      });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setBusy(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const payload = Object.fromEntries(form.entries());
    if (String(payload.password || '').length < 12) {
      setError('Kata laluan mesti sekurang-kurangnya 12 aksara.'); setBusy(false); return;
    }
    if (payload.password !== payload.password_confirmation) {
      setError('Pengesahan kata laluan tidak sepadan.'); setBusy(false); return;
    }
    try {
      const response = await fetch(`${ADMIN_API_BASE}/api/account-requests`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ ...payload, type: 'school' }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Permohonan tidak dapat dihantar.');
      setApprovalRequired(result.status !== 'approved');
      setSent(true); formElement.reset();
    } catch (err) { setError(err instanceof Error ? err.message : 'Permohonan tidak dapat dihantar.'); }
    finally { setBusy(false); }
  }
  return <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
    <Card className="w-full max-w-2xl"><CardHeader className="text-center">
      <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white"><School /></div>
      <CardTitle className="text-2xl">Pendaftaran Admin Sistem Sekolah</CardTitle>
      <p className="text-sm text-gray-500">
        {approvalRequired === null
          ? 'Memuatkan tetapan pendaftaran…'
          : approvalRequired
            ? 'Permohonan akan disemak oleh Super Admin sebelum sekolah dan akaun diaktifkan.'
            : 'Pendaftaran sekolah dan akaun Admin Sistem akan diluluskan secara automatik selepas dihantar.'}
      </p>
    </CardHeader><CardContent>
      {sent ? <div role="status" className="space-y-4 rounded-lg bg-green-50 p-5 text-green-900">
        <h2 className="font-semibold">{approvalRequired ? 'Permohonan dihantar' : 'Pendaftaran diluluskan'}</h2>
        <p>{approvalRequired
          ? 'Sekolah dan Admin Sistem akan aktif selepas Super Admin meluluskan permohonan.'
          : 'Sekolah dan akaun Admin Sistem telah diaktifkan. Anda boleh log masuk menggunakan No. KP dan kata laluan yang didaftarkan.'}</p>
        <a className="underline" href="/login">Kembali ke login Admin Sistem</a>
      </div> : <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className="mb-1 block text-sm font-medium" htmlFor="school_name">Nama sekolah</label><Input id="school_name" name="school_name" maxLength={255} required /></div>
        <div className="sm:col-span-2"><label className="mb-1 block text-sm font-medium" htmlFor="registration_no">No. pendaftaran sekolah (jika ada)</label><Input id="registration_no" name="registration_no" maxLength={100} /></div>
        <div><label className="mb-1 block text-sm font-medium" htmlFor="nama">Nama Admin Sistem</label><Input id="nama" name="nama" maxLength={255} required /></div>
        <div><label className="mb-1 block text-sm font-medium" htmlFor="no_kp">No. Kad Pengenalan</label><Input id="no_kp" name="no_kp" inputMode="numeric" maxLength={14} required /></div>
        <div><label className="mb-1 block text-sm font-medium" htmlFor="jawatan">Jawatan</label><Input id="jawatan" name="jawatan" maxLength={255} /></div>
        <div><label className="mb-1 block text-sm font-medium" htmlFor="telefon">Telefon</label><Input id="telefon" name="telefon" type="tel" maxLength={20} /></div>
        <div className="sm:col-span-2"><label className="mb-1 block text-sm font-medium" htmlFor="emel">Emel</label><Input id="emel" name="emel" type="email" maxLength={255} /></div>
        <div><label className="mb-1 block text-sm font-medium" htmlFor="password">Kata laluan Admin Sistem</label><Input id="password" name="password" type="password" minLength={12} autoComplete="new-password" required /></div>
        <div><label className="mb-1 block text-sm font-medium" htmlFor="password_confirmation">Sahkan kata laluan</label><Input id="password_confirmation" name="password_confirmation" type="password" minLength={12} autoComplete="new-password" required /></div>
        {error && <p role="alert" className="sm:col-span-2 text-sm text-red-600">{error}</p>}
        <div className="flex flex-wrap gap-3 sm:col-span-2"><Button disabled={busy || approvalRequired === null}>{busy ? 'Menghantar…' : 'Hantar permohonan'}</Button><a className="self-center text-sm text-primary underline" href="/login">Sudah diluluskan? Log masuk</a></div>
      </form>}
    </CardContent></Card>
  </div>;
}
