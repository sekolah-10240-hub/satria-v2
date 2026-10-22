'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { loginWithIC, getAdminUser } from '@/lib/auth';
import { ShieldCheck } from 'lucide-react';

function SuperAdminLoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [ic, setIc] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (getAdminUser()?.role === 'super_admin') router.replace('/super-admin');
  }, [router]);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      await loginWithIC(ic, 'super_admin');
      router.replace(search.get('next') || '/super-admin');
    } catch (err) { setError(err instanceof Error ? err.message : 'Log masuk gagal.'); }
    finally { setBusy(false); }
  }
  return <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4">
    <Card className="w-full max-w-md shadow-xl"><CardHeader className="text-center">
      <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl bg-indigo-700 text-white"><ShieldCheck className="h-7 w-7" /></div>
      <CardTitle className="text-2xl">SATRIA Super Admin</CardTitle>
      <p className="text-sm text-gray-500">Portal pengurusan semua sekolah</p>
    </CardHeader><CardContent><form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-medium" htmlFor="super-admin-ic">No. Kad Pengenalan Super Admin</label>
      <Input id="super-admin-ic" value={ic} onChange={event => setIc(event.target.value)} inputMode="numeric" autoComplete="username" required />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <Button className="w-full" disabled={busy}>{busy ? 'Menyemak…' : 'Log Masuk Super Admin'}</Button>
      <p className="text-center text-sm"><a className="text-primary underline" href="/login">Ke login Admin Sistem Sekolah</a></p>
    </form></CardContent></Card>
  </div>;
}

export default function SuperAdminLoginPage() {
  return <Suspense fallback={<div className="p-10 text-center">Memuatkan…</div>}><SuperAdminLoginForm /></Suspense>;
}
